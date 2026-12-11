-- Fixed installment financing plan for "cuotas" sales while keeping
-- full backwards compatibility with "contado" and existing sales.

begin;

alter table public.urbanizaciones
  add column if not exists propietario_nombre text,
  add column if not exists propietario_ci text,
  add column if not exists superficie_total_m2 numeric(14,2),
  add column if not exists ubicacion_legal text,
  add column if not exists codigo_catastral text,
  add column if not exists matricula_ddrr text,
  add column if not exists escritura_publica text;

alter table public.ventas
  add column if not exists cuota_inicial numeric(14,2),
  add column if not exists plazo_anios integer,
  add column if not exists total_cuotas integer,
  add column if not exists monto_cuota_mensual numeric(14,2);

alter table public.ventas
  drop constraint if exists ventas_cuota_inicial_chk,
  drop constraint if exists ventas_plazo_anios_chk,
  drop constraint if exists ventas_total_cuotas_chk,
  drop constraint if exists ventas_monto_cuota_mensual_chk;

alter table public.ventas
  add constraint ventas_cuota_inicial_chk
    check (cuota_inicial is null or (cuota_inicial >= 0 and cuota_inicial < precio_final)),
  add constraint ventas_plazo_anios_chk
    check (plazo_anios is null or (plazo_anios >= 1 and plazo_anios <= 30)),
  add constraint ventas_total_cuotas_chk
    check (total_cuotas is null or total_cuotas >= 1),
  add constraint ventas_monto_cuota_mensual_chk
    check (monto_cuota_mensual is null or monto_cuota_mensual > 0);

create or replace function public.register_sale(p_input jsonb)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_lot_id uuid;
  v_client_id uuid;
  v_sale_id uuid;
  v_lot public.lotes%rowtype;
  v_name text;
  v_identification text;
  v_price numeric(14,2);
  v_tipo text;
  v_moneda text;
  v_forma_pago text;
  v_sale_date timestamptz;
  v_raw_cuota_inicial text;
  v_raw_plazo_anios text;
  v_cuota_inicial numeric(14,2) := null;
  v_plazo_anios integer := null;
  v_total_cuotas integer := null;
  v_monto_cuota_mensual numeric(14,2) := null;
  v_receipt_number text;
  v_receipt_data jsonb;
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner role required';
  end if;
  if p_input is null or jsonb_typeof(p_input) <> 'object'
    or nullif(p_input->>'lote_id', '') is null
    or (p_input->>'lote_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or nullif(p_input->>'precio_final', '') is null
    or (p_input->>'precio_final') !~ '^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$'
    or nullif(p_input->>'fecha_venta', '') is null
    or (p_input->>'fecha_venta') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception using errcode = '22023', message = 'invalid sale data';
  end if;

  v_lot_id := (p_input->>'lote_id')::uuid;
  v_price := (p_input->>'precio_final')::numeric(14,2);
  v_tipo := p_input->>'tipo';
  v_moneda := p_input->>'moneda';
  v_forma_pago := btrim(p_input->>'forma_pago');
  v_sale_date := ((p_input->>'fecha_venta')::date::timestamp at time zone 'UTC');

  if (p_input ? 'cliente_id') = (p_input ? 'cliente') then
    raise exception using errcode = '22023', message = 'exactly one customer is required';
  end if;
  if v_tipo is null
    or v_tipo not in ('contado', 'cuotas')
    or nullif(v_forma_pago, '') is null
    or length(p_input->>'forma_pago') > 120
    or v_price <= 0
    or v_moneda is null
    or v_moneda !~ '^[A-Z]{3}$' then
    raise exception using errcode = '22023', message = 'invalid sale data';
  end if;

  if v_tipo = 'cuotas' then
    v_raw_cuota_inicial := nullif(btrim(coalesce(p_input->>'cuota_inicial', '')), '');
    v_raw_plazo_anios := nullif(btrim(coalesce(p_input->>'plazo_anios', '')), '');

    if v_raw_cuota_inicial is null then
      v_raw_cuota_inicial := '0';
    end if;
    if v_raw_cuota_inicial !~ '^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$' then
      raise exception using errcode = 'P0001', message = 'FINANCING_INITIAL_PAYMENT_INVALID';
    end if;
    v_cuota_inicial := v_raw_cuota_inicial::numeric(14,2);
    if v_cuota_inicial < 0 or v_cuota_inicial >= v_price then
      raise exception using errcode = 'P0001', message = 'FINANCING_INITIAL_PAYMENT_INVALID';
    end if;

    if v_raw_plazo_anios is null or v_raw_plazo_anios !~ '^[0-9]+$' then
      raise exception using errcode = 'P0001', message = 'FINANCING_TERM_INVALID';
    end if;
    v_plazo_anios := v_raw_plazo_anios::integer;
    if v_plazo_anios < 1 or v_plazo_anios > 30 then
      raise exception using errcode = 'P0001', message = 'FINANCING_TERM_INVALID';
    end if;

    v_total_cuotas := v_plazo_anios * 12;
    v_monto_cuota_mensual := round((v_price - v_cuota_inicial) / v_total_cuotas, 2);
    if v_monto_cuota_mensual <= 0 then
      raise exception using errcode = 'P0001', message = 'FINANCING_PLAN_INVALID';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_lot_id::text, 0));
  select * into v_lot
  from public.lotes
  where id = v_lot_id
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'lot not found';
  end if;
  if v_lot.habilitado_para_venta is not true
    or exists (
      select 1 from public.ventas v
      where v.lote_id = v_lot_id
        and v.estado in ('vigente', 'totalmente_pagada')
    )
    or exists (
      select 1 from public.reservas r
      where r.lote_id = v_lot_id
        and lower(coalesce(r.estado, '')) = 'vigente'
        and (r.vence_en is null or r.vence_en >= current_date)
    ) then
    raise exception using errcode = 'P0001', message = 'LOT_NOT_AVAILABLE';
  end if;

  if p_input ? 'cliente_id' then
    v_client_id := (p_input->>'cliente_id')::uuid;
    perform 1 from public.clientes where id = v_client_id for key share;
    if not found then
      raise exception using errcode = 'P0002', message = 'client not found';
    end if;
  else
    v_name := nullif(btrim(p_input#>>'{cliente,nombre}'), '');
    v_identification := nullif(btrim(p_input#>>'{cliente,identificacion}'), '');
    if v_name is null or length(v_name) > 160
      or length(coalesce(v_identification, '')) > 80
      or length(coalesce(p_input#>>'{cliente,telefono}', '')) > 40
      or length(coalesce(p_input#>>'{cliente,email}', '')) > 254 then
      raise exception using errcode = '22023', message = 'invalid client data';
    end if;

    insert into public.clientes (nombre, identificacion, telefono, email, direccion)
    values (
      v_name,
      v_identification,
      nullif(btrim(p_input#>>'{cliente,telefono}'), ''),
      nullif(btrim(p_input#>>'{cliente,email}'), ''),
      nullif(btrim(p_input#>>'{cliente,direccion}'), '')
    )
    returning id into v_client_id;
  end if;

  insert into public.ventas (
    lote_id,
    cliente_id,
    tipo,
    precio_final,
    moneda,
    estado,
    fecha_venta,
    forma_pago,
    cuota_inicial,
    plazo_anios,
    total_cuotas,
    monto_cuota_mensual
  ) values (
    v_lot_id,
    v_client_id,
    v_tipo,
    v_price,
    v_moneda,
    'vigente',
    v_sale_date,
    v_forma_pago,
    v_cuota_inicial,
    v_plazo_anios,
    v_total_cuotas,
    v_monto_cuota_mensual
  )
  returning id into v_sale_id;

  if v_tipo = 'cuotas' and v_cuota_inicial > 0 then
    v_receipt_number := 'REC-' ||
      to_char(v_sale_date at time zone 'UTC', 'YYYYMMDD') || '-' ||
      lpad(nextval('public.recibo_numero_seq')::text, 8, '0');

    select jsonb_build_object(
      'numero', v_receipt_number,
      'fecha', v_sale_date,
      'concepto', 'Cuota inicial',
      'monto', v_cuota_inicial::text,
      'moneda', v_moneda,
      'medio_pago', v_forma_pago,
      'estado', 'valido',
      'cliente', c.nombre,
      'lote', l.numero,
      'manzano', coalesce(m.codigo, m.numero),
      'urbanizacion', u.nombre,
      'receptor', coalesce(au.email, auth.uid()::text, 'No disponible'),
      'copia_firmada', false
    )
    into v_receipt_data
    from public.clientes c
    join public.lotes l on l.id = v_lot_id
    join public.manzanos m on m.id = l.manzano_id
    join public.urbanizaciones u on u.id = m.urbanizacion_id
    left join auth.users au on au.id = auth.uid()
    where c.id = v_client_id;

    insert into public.pagos (
      venta_id,
      monto,
      moneda,
      medio_pago,
      recibido_por,
      estado,
      fecha_pago,
      numero_recibo,
      idempotency_key,
      recibo_datos
    ) values (
      v_sale_id,
      v_cuota_inicial,
      v_moneda,
      v_forma_pago,
      auth.uid(),
      'valido',
      v_sale_date,
      v_receipt_number,
      gen_random_uuid()::text,
      v_receipt_data
    );
  end if;

  return v_sale_id;
end;
$$;

drop function if exists public.admin_sale_detail(uuid);

create or replace function public.admin_sale_detail(p_venta_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_sale public.ventas%rowtype;
  v_paid numeric(14,2);
  v_balance numeric(14,2);
  v_detail jsonb;
begin
  if public.current_user_role() is distinct from 'owner' then
    raise exception using errcode = '42501', message = 'owner role required';
  end if;

  select * into v_sale from public.ventas where id = p_venta_id;
  if not found then
    raise exception using errcode = 'P0002', message = 'sale not found';
  end if;
  if exists (
    select 1 from public.pagos p
    where p.venta_id = v_sale.id
      and p.estado = 'valido'
      and (p.moneda is distinct from v_sale.moneda or p.monto is null)
  ) then
    raise exception using errcode = 'P0001', message = 'SALE_PAYMENT_DATA_INCONSISTENT';
  end if;

  select coalesce(sum(p.monto), 0)::numeric(14,2)
    into v_paid
  from public.pagos p
  where p.venta_id = v_sale.id and p.estado = 'valido';
  if v_paid > v_sale.precio_final then
    raise exception using errcode = 'P0001', message = 'SALE_BALANCE_INCONSISTENT';
  end if;
  v_balance := v_sale.precio_final - v_paid;

  select jsonb_build_object(
    'id', v_sale.id,
    'tipo', v_sale.tipo,
    'precio_final', v_sale.precio_final::text,
    'moneda', v_sale.moneda,
    'estado', v_sale.estado::text,
    'fecha_venta', v_sale.fecha_venta,
    'forma_pago', v_sale.forma_pago,
    'cuota_inicial', v_sale.cuota_inicial::text,
    'plazo_anios', v_sale.plazo_anios,
    'total_cuotas', v_sale.total_cuotas,
    'monto_cuota_mensual', v_sale.monto_cuota_mensual::text,
    'total_pagado', v_paid::text,
    'saldo_pendiente', v_balance::text,
    'cliente', jsonb_build_object(
      'id', c.id,
      'nombre', c.nombre,
      'nombre_completo', c.nombre_completo,
      'identificacion', c.identificacion,
      'tipo_documento', c.tipo_documento,
      'numero_documento', c.numero_documento,
      'telefono', c.telefono,
      'email', c.email,
      'direccion', c.direccion
    ),
    'lote', jsonb_build_object(
      'id', l.id,
      'numero', l.numero,
      'superficie_m2', l.superficie_m2::text,
      'manzano', jsonb_build_object('id', m.id, 'codigo', m.codigo, 'numero', m.numero),
      'urbanizacion', u.nombre,
      'urbanizacion_ubicacion', u.ubicacion,
      'urbanizacion_datos', jsonb_build_object(
        'propietario_nombre', u.propietario_nombre,
        'propietario_ci', u.propietario_ci,
        'superficie_total_m2', u.superficie_total_m2::text,
        'ubicacion_legal', u.ubicacion_legal,
        'codigo_catastral', u.codigo_catastral,
        'matricula_ddrr', u.matricula_ddrr,
        'escritura_publica', u.escritura_publica
      ),
      'lados', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', ll.id,
          'orden', ll.orden,
          'direccion', ll.direccion,
          'longitud_m', ll.longitud_m::text,
          'referencia', ll.referencia
        ) order by ll.orden nulls last, ll.id)
        from public.lote_lados ll
        where ll.lote_id = l.id
      ), '[]'::jsonb)
    ),
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'monto', p.monto::text,
        'moneda', p.moneda,
        'medio_pago', p.medio_pago,
        'concepto', coalesce(p.recibo_datos->>'concepto', 'Pago de venta de lote ' || l.numero),
        'fecha_pago', p.fecha_pago,
        'estado', p.estado::text,
        'numero_recibo', p.numero_recibo,
        'recibido_por', p.recibido_por,
        'recibido_por_email', au.email
      ) order by p.fecha_pago, p.id)
      from public.pagos p
      left join auth.users au on au.id = p.recibido_por
      where p.venta_id = v_sale.id
    ), '[]'::jsonb)
  )
  into v_detail
  from public.clientes c
  join public.lotes l on l.id = v_sale.lote_id
  join public.manzanos m on m.id = l.manzano_id
  join public.urbanizaciones u on u.id = m.urbanizacion_id
  where c.id = v_sale.cliente_id;

  return v_detail;
end;
$$;

revoke all on function public.register_sale(jsonb) from public, anon, authenticated;
revoke all on function public.admin_sale_detail(uuid) from public, anon, authenticated;

grant execute on function public.register_sale(jsonb) to authenticated;
grant execute on function public.admin_sale_detail(uuid) to authenticated;

commit;
