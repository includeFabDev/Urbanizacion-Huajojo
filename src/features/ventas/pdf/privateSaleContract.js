const cardinalDirections = [
  { key: "norte", labels: ["n", "norte"] },
  { key: "sur", labels: ["s", "sur"] },
  { key: "este", labels: ["e", "este", "oriente"] },
  { key: "oeste", labels: ["o", "w", "oeste", "occidente"] },
];

export function getPrivateSaleContractDefaults(sale, date = new Date()) {
  const legal = sale.urbanizacion || sale.lote.urbanizacion_datos || {};
  const sides = mapSaleSides(sale.lote.lados);
  const dateText = new Intl.DateTimeFormat("es-BO", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  return {
    propietario_nombre: legal.propietario_nombre || "",
    propietario_ci: legal.propietario_ci || "",
    propietario_tratamiento: "",
    comprador_nombre: sale.cliente.nombre_completo || sale.cliente.nombre || "",
    comprador_ci: sale.cliente.numero_documento || sale.cliente.identificacion || "",
    comprador_tratamiento: "",
    fecha_documento: dateText,
    tipo_cambio_bob: sale.tipo_cambio_bob || "6.96",
    cuota_inicial: contractNumericField(sale.cuota_inicial),
    cantidad_cuotas: contractNumericField(sale.total_cuotas ?? sale.cantidad_cuotas),
    monto_cuota: contractNumericField(sale.monto_cuota_mensual ?? sale.monto_cuota),
    colindancias: Object.fromEntries(cardinalDirections.map(({ key }) => [
      key,
      {
        referencia: sides[key]?.referencia || "No especificado",
        metros: sides[key]?.longitud_m || "",
      },
    ])),
  };
}

export function mapSaleSides(sides = []) {
  const mapped = {};
  for (const side of sides) {
    const direction = normalizeDirection(side.direccion);
    if (direction && !mapped[direction]) mapped[direction] = side;
  }
  return mapped;
}

export function buildPrivateSaleContractClauses(sale, contract) {
  const sellerTerms = getPersonTerms(contract.propietario_tratamiento, "seller");
  const buyerTerms = getPersonTerms(contract.comprador_tratamiento, "buyer");
  const currency = currencyDetails(sale.moneda);
  const price = formatMoney(sale.precio_final);
  const monthlyPaymentBob = calculateMonthlyPaymentBob(
    contract.monto_cuota,
    sale.moneda,
    contract.tipo_cambio_bob || sale.tipo_cambio_bob,
  );
  const installments = Number(contract.cantidad_cuotas || 0);
  const installmentYears = formatInstallmentDuration(installments);
  const sideText = (direction) => {
    const side = contract.colindancias[direction];
    const rawMeters = side.metros.trim();
    const meters = rawMeters && Number.isFinite(Number(rawMeters))
      ? formatMoney(rawMeters)
      : rawMeters || "No especificada";
    return {
      reference: side.referencia.trim() || "No especificado",
      meters,
    };
  };
  const buyer = contract.comprador_nombre.trim() || "No especificado";
  const buyerId = contract.comprador_ci.trim() || "No especificado";
  const seller = contract.propietario_nombre.trim() || "No especificado";
  const sellerId = contract.propietario_ci.trim() || "No especificado";
  const lotArea = formatMoney(sale.lote.superficie_m2);
  const block = sale.lote.manzano.codigo || sale.lote.manzano.numero || "No especificado";
  const lotNumber = sale.lote.numero || "No especificado";

  const secondClause = sale.tipo === "cuotas"
    ? `Yo, la persona ${buyer} con C.I. Nº ${buyerId}, mayor de edad, hábil por derecho, en la fecha y mediante el presente documento, manifiesto mi voluntad de adquirir mediante crédito a ${installments} meses (${installmentYears}), un lote de terreno en la urbanización “Huajojó”, ubicado en la Mzna ${block}, Lote Nº ${lotNumber}, con una superficie de ${lotArea} M2.`
    : `Yo, la persona ${buyer} con C.I. Nº ${buyerId}, mayor de edad, hábil por derecho, en la fecha y mediante el presente documento, manifiesto mi voluntad de adquirir al contado, un lote de terreno en la urbanización “Huajojó”, ubicado en la Mzna ${block}, Lote Nº ${lotNumber}, con una superficie de ${lotArea} M2.`;

  const fourthClause = sale.tipo === "cuotas"
    ? `El precio libremente convenido entre partes es de ${price} ${currency.name}, que ${buyerTerms.article} cancelará con una cuota inicial de ${formatMoney(contract.cuota_inicial)} ${currency.symbol} o su equivalente en bolivianos, y el saldo en ${installments} cuotas mensuales, iguales y consecutivas de ${formatMoney(contract.monto_cuota)} ${currency.name} (equivalente a ${formatMoney(monthlyPaymentBob)} BOLIVIANOS).`
    : `El precio libremente convenido entre partes es de ${price} ${currency.name}, monto que ${buyerTerms.article} cancela en su totalidad al contado mediante ${sale.forma_pago}, declarando ${sellerTerms.article} haber recibido dicho importe a su entera satisfacción.`;

  const fifthClause = sale.tipo === "cuotas"
    ? `En caso de incumplimiento al pago de tres (3) cuotas mensuales continuadas, o seis (6) discontinuadas, dará lugar a la resolución del presente contrato, quedando a favor de ${sellerTerms.article} como pago de daños y perjuicios todas las cuotas pagadas por ${buyerTerms.article}, sin posibilidad de reclamo alguno posterior, debiendo en su caso ${buyerTerms.article}, si se encontrara en posesión del lote, desocuparlo en el plazo de 45 días, computables a partir de que ${sellerTerms.ownerArticle} lo intime mediante carta notariada.`
    : `${sellerTerms.article[0].toLocaleUpperCase("es-BO")}${sellerTerms.article.slice(1)} garantiza la evicción y saneamiento de ley sobre el lote objeto de la presente transferencia, declarando que sobre el mismo no pesa gravamen, hipoteca ni restricción alguna que limite su libre disposición.`;

  const boundaries = ["norte", "sur", "este", "oeste"].map((direction) => {
    const side = sideText(direction);
    return `AL ${direction.toLocaleUpperCase("es-BO")} con ${side.reference}, con un frente de ${side.meters} mt.`;
  });
  const legal = sale.urbanizacion || sale.lote.urbanizacion_datos || {};

  return {
    seller,
    sellerId,
    sellerRole: sellerTerms.signature,
    buyer,
    buyerId,
    buyerRole: buyerTerms.signature,
    date: contract.fecha_documento.trim(),
    clauses: [
      {
        label: null,
        text: "Conste por el presente documento privado de VENTA DE TERRENO, que a solo reconocimiento de firmas de acuerdo al Art. 454 del Código Civil, surtirá los efectos legales sujeto al tenor de las siguientes cláusulas y condiciones:",
      },
      {
        label: "PRIMERA.-",
        text: `Yo ${seller}, con C.I. Nº ${sellerId}, mayor de edad y hábil por ley, declaro ser ${sellerTerms.ownerDescription} de un predio rústico de ${formatMoney(legal.superficie_total_m2)} M2., ubicado en la ${legal.ubicacion_legal || "No especificado"}, código catastral: ${legal.codigo_catastral || "No especificado"}, cuyo derecho propietario lo tengo debidamente inscrito en DD.RR., bajo la matrícula computarizada Nº ${legal.matricula_ddrr || "No especificado"}, escritura pública Nº ${legal.escritura_publica || "No especificado"}, donde tengo en construcción la urbanización “Huajojó”, terrenos saneados por ley que no presentan hipotecas, gravámenes, ni anotaciones preventivas de ninguna índole.`,
      },
      { label: "SEGUNDA.-", text: secondClause },
      {
        label: "TERCERA.-",
        text: `El lote mencionado anteriormente tiene las siguientes colindancias y medidas:\n${boundaries.join("\n")}\nHaciendo una superficie total de ${lotArea} M2.`,
      },
      { label: "CUARTA.- (Forma de pago.)", text: fourthClause },
      {
        label: "QUINTA.-",
        qualifier: sale.tipo === "cuotas" ? "(De la resolución de contrato)" : null,
        text: fifthClause,
      },
      {
        label: "SEXTA.-",
        text: `Al pago de la última cuota, una vez cancelado el costo total del lote de terreno, ${sellerTerms.article} y ${buyerTerms.article} suscribirán la minuta definitiva de transferencia, aclarando que los gastos de minuta y otros para la legalización de los títulos corren por cuenta exclusiva de ${buyerTerms.article}; así mismo ${buyerTerms.article} acepta y se sujeta a las normas de la URBANIZACIÓN, y en conformidad de los artículos 537, 538 y 585 estipulados en el Código Civil, ambas partes, en señal de aceptación y conformidad, firmamos el presente documento en triple ejemplar de un mismo tenor y para un solo efecto legal.`,
      },
    ],
  };
}

function getPersonTerms(treatment, person) {
  if (person === "seller") {
    if (treatment === "masculino") {
      return {
        article: "el vendedor",
        ownerArticle: "el propietario",
        ownerDescription: "el único y legítimo propietario",
        signature: "VENDEDOR / PROPIETARIO",
      };
    }
    if (treatment === "femenino") {
      return {
        article: "la vendedora",
        ownerArticle: "la propietaria",
        ownerDescription: "la única y legítima propietaria",
        signature: "VENDEDORA / PROPIETARIA",
      };
    }
  }

  if (person === "buyer") {
    if (treatment === "masculino") {
      return { article: "el comprador", signature: "COMPRADOR" };
    }
    if (treatment === "femenino") {
      return { article: "la compradora", signature: "COMPRADORA" };
    }
  }

  throw new Error(`Selecciona el tratamiento contractual del ${person === "seller" ? "vendedor/a" : "comprador/a"}.`);
}

export function formatInstallmentDuration(months) {
  const safeMonths = Math.max(0, Math.trunc(Number(months) || 0));
  const years = Math.floor(safeMonths / 12);
  const remainingMonths = safeMonths % 12;
  const yearText = years ? `${years} ${years === 1 ? "año" : "años"}` : "";
  const monthText = remainingMonths
    ? `${remainingMonths} ${remainingMonths === 1 ? "mes" : "meses"}`
    : "";
  return [yearText, monthText].filter(Boolean).join(" y ") || "0 meses";
}

export function calculateMonthlyPaymentBob(amount, currency, exchangeRate) {
  const parsedAmount = Number(amount) || 0;
  const rate = Number(exchangeRate) || 6.96;
  return currency === "BOB" ? parsedAmount : parsedAmount * rate;
}

export function formatMoney(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "No especificado";
  return new Intl.NumberFormat("es-BO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function currencyDetails(currency) {
  if (currency === "BOB") return { name: "BOLIVIANOS", symbol: "Bs" };
  return { name: "DÓLARES AMERICANOS", symbol: "$us" };
}

function normalizeDirection(value) {
  const normalized = String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/^al\s+/, "")
    .trim();
  return cardinalDirections.find(({ labels }) => labels.includes(normalized))?.key || null;
}

function contractNumericField(value) {
  return value != null && value !== "" ? String(value) : "";
}
