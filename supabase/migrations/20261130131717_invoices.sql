alter table public.quotes
  add constraint quotes_id_user_id_key unique (id, user_id);

comment on column public.document_counters.series is
  'Serie del documento: P = presupuestos, F = facturas.';

create table public.invoices (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid()
                     references auth.users (id) on delete cascade,
  client_id          uuid not null,
  quote_id           uuid,
  number             text check (number ~ '^[0-9]{4}-[0-9]{4,}$'),
  status             text not null default 'draft'
                     check (status in ('draft', 'issued', 'paid')),
  issue_date         date,
  due_date           date,
  payment_terms_days int not null default 30
                     check (payment_terms_days between 0 and 120),
  irpf_rate          numeric(5,2) not null default 0 check (irpf_rate between 0 and 100),
  notes              text check (char_length(notes) <= 1000),
  subtotal           numeric(12,2) not null check (subtotal >= 0),
  vat_total          numeric(12,2) not null check (vat_total >= 0),
  irpf_total         numeric(12,2) not null check (irpf_total >= 0),
  total              numeric(12,2) not null check (total >= 0),
  client_snapshot    jsonb check (jsonb_typeof(client_snapshot) = 'object'),
  issuer_snapshot    jsonb check (jsonb_typeof(issuer_snapshot) = 'object'),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint invoices_user_id_number_key unique (user_id, number),
  constraint invoices_quote_id_key unique (quote_id),
  constraint invoices_issued_fields_check check (
    case
      when status = 'draft' then
        number is null and issue_date is null and due_date is null
        and client_snapshot is null and issuer_snapshot is null
      else
        number is not null and issue_date is not null and due_date is not null
        and client_snapshot is not null and issuer_snapshot is not null
    end
  ),
  constraint invoices_number_year_check
    check (number is null or left(number, 4)::int = extract(year from issue_date)::int),
  constraint invoices_due_date_check
    check (due_date is null or due_date = issue_date + payment_terms_days),
  constraint invoices_irpf_total_le_subtotal_check check (irpf_total <= subtotal),
  constraint invoices_total_consistency_check check (total = subtotal + vat_total - irpf_total),
  constraint invoices_client_id_user_id_fkey
    foreign key (client_id, user_id) references public.clients (id, user_id)
    on delete no action,
  constraint invoices_quote_id_user_id_fkey
    foreign key (quote_id, user_id) references public.quotes (id, user_id)
    on delete no action
);

comment on table public.invoices is
  'Facturas (cabecera). Totales calculados por el dominio en TS (D-B2). Se crean y editan con save_invoice(), se emiten con issue_invoice() y se cobran con mark_invoice_paid(). Emitidas y cobradas quedan bloqueadas (D-B29).';
comment on column public.invoices.number is
  'AAAA-NNNN, correlativo y sin huecos por usuario y año (serie F de document_counters). Null en el borrador; lo asigna issue_invoice() (D-B1, D-B27).';
comment on column public.invoices.status is
  'draft → issued → paid, sin vuelta atrás (D-B26). "Vencida" no se guarda: es issued con due_date < hoy (D-B4).';
comment on column public.invoices.quote_id is
  'Presupuesto aceptado del que procede, si lo hay. Único: una factura por presupuesto (D-B25). Se fija al crear el borrador.';
comment on column public.invoices.issue_date is
  'Fecha de emisión en hora de Madrid, puesta por issue_invoice(). Null en el borrador (D-B23, D-B28).';
comment on column public.invoices.due_date is
  'issue_date + payment_terms_days, puesta por issue_invoice(). Null en el borrador (D-B24).';
comment on column public.invoices.payment_terms_days is
  'Plazo de pago en días (0–120, 30 por defecto). El borrador guarda el plazo, no la fecha (D-B24).';
comment on column public.invoices.irpf_total is
  'round(subtotal × irpf_rate / 100), half-up. Se resta del total.';
comment on column public.invoices.total is
  'subtotal + vat_total − irpf_total.';
comment on column public.invoices.client_snapshot is
  'Copia de name, tax_id, address y email del cliente al emitir. Si el cliente cambia, la factura conserva sus datos (D-B5).';
comment on column public.invoices.issuer_snapshot is
  'Copia de name, tax_id, address, email y phone de business_profiles al emitir. El PDF lee solo los snapshots (D-B30).';

create trigger invoices_set_updated_at
  before update on public.invoices
  for each row execute function public.set_updated_at();

alter table public.invoices enable row level security;

revoke all on table public.invoices from anon;
revoke truncate on table public.invoices from authenticated;

revoke update on table public.invoices from authenticated;
grant update (
  client_id, payment_terms_days, irpf_rate, notes,
  subtotal, vat_total, irpf_total, total
) on table public.invoices to authenticated;

create policy "invoices: ver las propias"
  on public.invoices for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "invoices: crear borradores propios"
  on public.invoices for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'draft'
    and number is null
    and issue_date is null
    and due_date is null
    and client_snapshot is null
    and issuer_snapshot is null
  );

create policy "invoices: editar los borradores propios"
  on public.invoices for update
  to authenticated
  using ((select auth.uid()) = user_id and status = 'draft')
  with check ((select auth.uid()) = user_id and status = 'draft');

create policy "invoices: borrar los borradores propios"
  on public.invoices for delete
  to authenticated
  using ((select auth.uid()) = user_id and status = 'draft');

create index invoices_client_id_user_id_idx on public.invoices (client_id, user_id);

create table public.invoice_lines (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id) on delete cascade,
  position    int not null check (position >= 0),
  description text not null check (char_length(description) between 1 and 500),
  quantity    numeric(12,2) not null check (quantity > 0),
  unit_price  numeric(12,2) not null check (unit_price >= 0),
  vat_rate    smallint not null check (vat_rate in (0, 4, 10, 21)),
  base        numeric(12,2) not null check (base >= 0),
  created_at  timestamptz not null default now(),
  constraint invoice_lines_invoice_id_position_key unique (invoice_id, position)
);

comment on table public.invoice_lines is
  'Líneas de una factura. Sin user_id: la RLS comprueba que la factura padre es del usuario (D-B6). Solo se tocan mientras la factura está en borrador (D-B29).';
comment on column public.invoice_lines.position is
  'Orden de la línea dentro de la factura (0, 1, 2…).';
comment on column public.invoice_lines.base is
  'round(quantity × unit_price), half-up, calculada por el dominio.';

alter table public.invoice_lines enable row level security;

revoke all on table public.invoice_lines from anon;
revoke update, truncate on table public.invoice_lines from authenticated;

create policy "invoice_lines: ver las de facturas propias"
  on public.invoice_lines for select
  to authenticated
  using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_id
        and i.user_id = (select auth.uid())
    )
  );

create policy "invoice_lines: crear en borradores propios"
  on public.invoice_lines for insert
  to authenticated
  with check (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_id
        and i.user_id = (select auth.uid())
        and i.status = 'draft'
    )
  );

create policy "invoice_lines: borrar en borradores propios"
  on public.invoice_lines for delete
  to authenticated
  using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_id
        and i.user_id = (select auth.uid())
        and i.status = 'draft'
    )
  );

create or replace function private.invoices_guard_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_from_api boolean := current_user in ('anon', 'authenticated');
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception using errcode = 'P0001', message = 'invoice_insert_not_draft';
    end if;
    return new;
  end if;

  if old.status = 'draft' then
    if new.status = 'draft' then
      return new;
    end if;
    if new.status = 'issued'
       and not v_from_api
       and new.number is not null
       and new.issue_date is not null
       and new.due_date is not null
       and new.client_snapshot is not null
       and new.issuer_snapshot is not null then
      return new;
    end if;
    raise exception using errcode = 'P0001', message = 'invoice_invalid_transition';
  end if;

  if old.status = 'issued'
     and new.status = 'paid'
     and not v_from_api
     and (to_jsonb(new) - 'status' - 'updated_at') = (to_jsonb(old) - 'status' - 'updated_at') then
    return new;
  end if;

  raise exception using errcode = 'P0001', message = 'invoice_locked';
end;
$$;

comment on function private.invoices_guard_write() is
  'Trigger BEFORE INSERT/UPDATE de invoices: se inserta solo en borrador; el borrador se edita libremente; draft → issued y issued → paid solo desde funciones del dueño (no por la API); fuera del borrador no cambia nada más.';

revoke execute on function private.invoices_guard_write() from public, anon, authenticated;

create trigger invoices_guard_write
  before insert or update on public.invoices
  for each row execute function private.invoices_guard_write();

create or replace function private.invoices_guard_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'draft' then
    return old;
  end if;

  if not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;

  raise exception using errcode = 'P0001', message = 'invoice_locked';
end;
$$;

comment on function private.invoices_guard_delete() is
  'Trigger BEFORE DELETE de invoices: solo se borran borradores, salvo en la cascada al borrar el usuario (su fila de auth.users ya no existe).';

revoke execute on function private.invoices_guard_delete() from public, anon, authenticated;

create trigger invoices_guard_delete
  before delete on public.invoices
  for each row execute function private.invoices_guard_delete();

create or replace function private.invoice_lines_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    select i.status into v_status from public.invoices i where i.id = old.invoice_id;
    if found and v_status <> 'draft' then
      raise exception using errcode = 'P0001', message = 'invoice_locked';
    end if;
  end if;

  if tg_op in ('INSERT', 'UPDATE') then
    select i.status into v_status from public.invoices i where i.id = new.invoice_id;
    if found and v_status <> 'draft' then
      raise exception using errcode = 'P0001', message = 'invoice_locked';
    end if;
    return new;
  end if;

  return old;
end;
$$;

comment on function private.invoice_lines_guard() is
  'Trigger BEFORE INSERT/UPDATE/DELETE de invoice_lines: la factura padre debe estar en borrador. Si el padre ya no existe es un borrado en cascada y se permite.';

revoke execute on function private.invoice_lines_guard() from public, anon, authenticated;

create trigger invoice_lines_guard
  before insert or update or delete on public.invoice_lines
  for each row execute function private.invoice_lines_guard();

create or replace function public.save_invoice(
  p_invoice_id         uuid,
  p_client_id          uuid,
  p_quote_id           uuid,
  p_payment_terms_days int,
  p_irpf_rate          numeric,
  p_notes              text,
  p_subtotal           numeric,
  p_vat_total          numeric,
  p_irpf_total         numeric,
  p_total              numeric,
  p_lines              jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id      uuid := auth.uid();
  v_invoice_id   uuid;
  v_quote_status text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  if p_lines is null
     or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) not between 1 and 100 then
    raise exception using errcode = 'P0001', message = 'invoice_lines_required';
  end if;

  if p_invoice_id is null then
    if p_quote_id is not null then
      select q.status into v_quote_status
      from public.quotes q
      where q.id = p_quote_id
        and q.user_id = v_user_id;

      if v_quote_status is distinct from 'accepted' then
        raise exception using errcode = 'P0001', message = 'quote_not_accepted';
      end if;

      if exists (select 1 from public.invoices i where i.quote_id = p_quote_id) then
        raise exception using errcode = 'P0001', message = 'quote_already_invoiced';
      end if;
    end if;

    insert into public.invoices (
      client_id, quote_id, payment_terms_days, irpf_rate, notes,
      subtotal, vat_total, irpf_total, total
    )
    values (
      p_client_id, p_quote_id, coalesce(p_payment_terms_days, 30),
      coalesce(p_irpf_rate, 0), p_notes,
      p_subtotal, p_vat_total, p_irpf_total, p_total
    )
    returning id into v_invoice_id;
  else
    update public.invoices
    set client_id          = p_client_id,
        payment_terms_days = coalesce(p_payment_terms_days, 30),
        irpf_rate          = coalesce(p_irpf_rate, 0),
        notes              = p_notes,
        subtotal           = p_subtotal,
        vat_total          = p_vat_total,
        irpf_total         = p_irpf_total,
        total              = p_total
    where id = p_invoice_id
      and user_id = v_user_id
      and status = 'draft'
    returning id into v_invoice_id;

    if v_invoice_id is null then
      raise exception using errcode = 'P0001', message = 'invoice_not_editable';
    end if;

    delete from public.invoice_lines where invoice_id = v_invoice_id;
  end if;

  insert into public.invoice_lines (
    invoice_id, position, description, quantity, unit_price, vat_rate, base
  )
  select v_invoice_id, l.position, l.description, l.quantity, l.unit_price,
         l.vat_rate, l.base
  from jsonb_to_recordset(p_lines) as l (
    position    int,
    description text,
    quantity    numeric,
    unit_price  numeric,
    vat_rate    smallint,
    base        numeric
  );

  return v_invoice_id;
end;
$$;

comment on function public.save_invoice(uuid, uuid, uuid, int, numeric, text, numeric, numeric, numeric, numeric, jsonb) is
  'Crea (p_invoice_id null) o edita un borrador de factura con sus líneas, de forma atómica. p_quote_id solo se usa al crear (presupuesto aceptado y sin factura). Guarda los totales del dominio; no recalcula. Devuelve el id.';

revoke execute on function public.save_invoice(uuid, uuid, uuid, int, numeric, text, numeric, numeric, numeric, numeric, jsonb) from public, anon;
grant execute on function public.save_invoice(uuid, uuid, uuid, int, numeric, text, numeric, numeric, numeric, numeric, jsonb) to authenticated;

create or replace function private.issue_invoice_on(p_id uuid, p_issue_date date)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id   uuid := auth.uid();
  v_invoice   public.invoices%rowtype;
  v_lines     int;
  v_issuer    jsonb;
  v_client    jsonb;
  v_year      int := extract(year from p_issue_date)::int;
  v_seq       int;
  v_number    text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  select * into v_invoice
  from public.invoices i
  where i.id = p_id
    and i.user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'invoice_not_found';
  end if;

  if v_invoice.status <> 'draft' then
    raise exception using errcode = 'P0001', message = 'invoice_not_draft';
  end if;

  select count(*) into v_lines from public.invoice_lines l where l.invoice_id = p_id;
  if v_lines not between 1 and 100 then
    raise exception using errcode = 'P0001', message = 'invoice_lines_required';
  end if;

  select jsonb_build_object(
           'name', bp.name, 'tax_id', bp.tax_id, 'address', bp.address,
           'email', bp.email, 'phone', bp.phone)
  into v_issuer
  from public.business_profiles bp
  where bp.user_id = v_user_id;

  if v_issuer is null then
    raise exception using errcode = 'P0001', message = 'business_profile_required';
  end if;

  select jsonb_build_object(
           'name', c.name, 'tax_id', c.tax_id, 'address', c.address, 'email', c.email)
  into v_client
  from public.clients c
  where c.id = v_invoice.client_id
    and c.user_id = v_user_id;

  v_seq := private.next_document_number('F', v_year);
  v_number := lpad(v_year::text, 4, '0') || '-'
    || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0');

  update public.invoices i
  set status          = 'issued',
      number          = v_number,
      issue_date      = p_issue_date,
      due_date        = p_issue_date + v_invoice.payment_terms_days,
      client_snapshot = v_client,
      issuer_snapshot = v_issuer
  where i.id = p_id
    and i.user_id = v_user_id;

  return v_number;
end;
$$;

comment on function private.issue_invoice_on(uuid, date) is
  'Emite un borrador del usuario actual con la fecha indicada: número correlativo (serie F, año de la fecha), vencimiento y snapshots. Solo la llaman issue_invoice() y el seed.';

revoke execute on function private.issue_invoice_on(uuid, date) from public, anon, authenticated;

create or replace function public.issue_invoice(p_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  return private.issue_invoice_on(p_id, (now() at time zone 'Europe/Madrid')::date);
end;
$$;

comment on function public.issue_invoice(uuid) is
  'Emite un borrador propio con la fecha de hoy en Madrid. Devuelve el número asignado (AAAA-NNNN). Errores P0001: not_authenticated, invoice_not_found, invoice_not_draft, invoice_lines_required, business_profile_required.';

revoke execute on function public.issue_invoice(uuid) from public, anon;
grant execute on function public.issue_invoice(uuid) to authenticated;

create or replace function public.mark_invoice_paid(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_status  text;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  select i.status into v_status
  from public.invoices i
  where i.id = p_id
    and i.user_id = v_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'invoice_not_found';
  end if;

  if v_status <> 'issued' then
    raise exception using errcode = 'P0001', message = 'invoice_not_issued';
  end if;

  update public.invoices i
  set status = 'paid'
  where i.id = p_id
    and i.user_id = v_user_id;
end;
$$;

comment on function public.mark_invoice_paid(uuid) is
  'Marca como cobrada una factura propia emitida. Definitivo (D-B26). Errores P0001: not_authenticated, invoice_not_found, invoice_not_issued.';

revoke execute on function public.mark_invoice_paid(uuid) from public, anon;
grant execute on function public.mark_invoice_paid(uuid) to authenticated;

create or replace function private.seed_demo_invoices()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id    uuid := auth.uid();
  v_today      date := (now() at time zone 'Europe/Madrid')::date;
  v_client_id  uuid;
  v_invoice_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'not_authenticated';
  end if;

  if not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Los datos demo solo se cargan en cuentas demo';
  end if;

  if exists (select 1 from public.invoices where user_id = v_user_id) then
    return;
  end if;

  select id into v_client_id from public.clients
  where user_id = v_user_id and tax_id = 'X1234567L';

  v_invoice_id := public.save_invoice(
    null, v_client_id, null, 30, 15, null,
    385.00, 80.85, 57.75, 408.10,
    jsonb_build_array(
      jsonb_build_object('position', 0, 'description', 'Traducción jurada de contrato mercantil (páginas)',
        'quantity', 8.00, 'unit_price', 35.00, 'vat_rate', 21, 'base', 280.00),
      jsonb_build_object('position', 1, 'description', 'Revisión terminológica y maquetación (horas)',
        'quantity', 2.50, 'unit_price', 42.00, 'vat_rate', 21, 'base', 105.00)
    )
  );
  perform private.issue_invoice_on(v_invoice_id, v_today - 60);
  perform public.mark_invoice_paid(v_invoice_id);

  select id into v_client_id from public.clients
  where user_id = v_user_id and tax_id = 'B87654328';

  v_invoice_id := public.save_invoice(
    null, v_client_id, null, 30, 0, 'Pago por transferencia bancaria.',
    489.40, 77.36, 0.00, 566.76,
    jsonb_build_array(
      jsonb_build_object('position', 0, 'description', 'Mantenimiento mensual de la tienda online',
        'quantity', 1.00, 'unit_price', 89.90, 'vat_rate', 21, 'base', 89.90),
      jsonb_build_object('position', 1, 'description', 'Sesión de fotografía de producto',
        'quantity', 1.00, 'unit_price', 250.00, 'vat_rate', 21, 'base', 250.00),
      jsonb_build_object('position', 2, 'description', 'Libro de recetas para regalo a clientes',
        'quantity', 10.00, 'unit_price', 14.95, 'vat_rate', 4, 'base', 149.50)
    )
  );
  perform private.issue_invoice_on(v_invoice_id, v_today - 40);

  select id into v_client_id from public.clients
  where user_id = v_user_id and tax_id = 'Y7654321G';

  v_invoice_id := public.save_invoice(
    null, v_client_id, null, 30, 7, null,
    344.40, 50.04, 24.11, 370.33,
    jsonb_build_array(
      jsonb_build_object('position', 0, 'description', 'Asesoría fiscal trimestral (horas)',
        'quantity', 3.50, 'unit_price', 60.00, 'vat_rate', 21, 'base', 210.00),
      jsonb_build_object('position', 1, 'description', 'Curso online de facturación (exento de IVA)',
        'quantity', 1.00, 'unit_price', 75.00, 'vat_rate', 0, 'base', 75.00),
      jsonb_build_object('position', 2, 'description', 'Cáterin de la sesión formativa (por persona)',
        'quantity', 6.00, 'unit_price', 9.90, 'vat_rate', 10, 'base', 59.40)
    )
  );
  perform private.issue_invoice_on(v_invoice_id, v_today - 7);
end;
$$;

comment on function private.seed_demo_invoices() is
  'Crea las tres facturas demo emitidas (cobrada, vencida y en plazo) del usuario demo actual, si aún no tiene facturas. Solo la llama seed_demo_data().';

revoke execute on function private.seed_demo_invoices() from public, anon;
grant execute on function private.seed_demo_invoices() to authenticated;

create or replace function public.seed_demo_data()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id     uuid := auth.uid();
  v_year_start  date := date_trunc('year', current_date)::date;
  v_issue_date  date;
  v_client_id   uuid;
  v_quote_id    uuid;
  v_quote       public.quotes%rowtype;
  v_lines       jsonb;
begin
  if v_user_id is null then
    raise exception 'Se necesita una sesión para cargar los datos demo';
  end if;

  if not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'Los datos demo solo se cargan en cuentas demo';
  end if;

  insert into public.business_profiles (user_id, name, tax_id, address, email, phone)
  values (
    v_user_id,
    'Demo Consulting S.L.',
    'B00000000',
    'Calle Ficticia 1, 28000 Madrid',
    'facturacion@demo-consulting.example',
    '+34 600 000 000'
  )
  on conflict (user_id) do nothing;

  insert into public.clients (user_id, name, tax_id, address, email, phone)
  values
    (
      v_user_id,
      'Talleres Imaginarios del Norte S.L.',
      'B76543219',
      'Calle Inventada 12, 48001 Bilbao (Bizkaia)',
      'administracion@talleres-imaginarios.example',
      '+34 600 000 001'
    ),
    (
      v_user_id,
      'Laura Gómez Ejemplo',
      '12345678Z',
      'Avenida de la Prueba 5, 3º B, 46001 Valencia',
      'laura.gomez@estudio-ejemplo.example',
      null
    ),
    (
      v_user_id,
      'Panadería La Espiga Ficticia S.L.',
      'B87654328',
      'Plaza Supuesta 3, 41001 Sevilla',
      null,
      '+34 600 000 003'
    ),
    (
      v_user_id,
      'Marco Rossi Demo',
      'X1234567L',
      'Carrer Fictici 27, 08001 Barcelona',
      'marco.rossi@traducciones-demo.example',
      '+34 600 000 004'
    ),
    (
      v_user_id,
      'Elena Petrova Muestra',
      'Y7654321G',
      'Calle del Simulacro 8, 50001 Zaragoza',
      'elena@fotografia-muestra.example',
      '+34 600 000 005'
    )
  on conflict (user_id, tax_id) do nothing;

  if not exists (select 1 from public.quotes where user_id = v_user_id) then

    select id into v_client_id from public.clients
    where user_id = v_user_id and tax_id = 'B76543219';

    v_issue_date := greatest(current_date - 40, v_year_start);
    v_quote_id := public.save_quote(
      null, v_client_id, v_issue_date, v_issue_date + 30, 15,
      'Incluye dos visitas al taller. Desplazamientos incluidos.',
      1583.25, 332.48, 237.49, 1678.24,
      jsonb_build_array(
        jsonb_build_object('position', 0, 'description', 'Consultoría de procesos de producción (horas)',
          'quantity', 12.50, 'unit_price', 65.00, 'vat_rate', 21, 'base', 812.50),
        jsonb_build_object('position', 1, 'description', 'Jornada de formación para el equipo de taller',
          'quantity', 1.00, 'unit_price', 450.00, 'vat_rate', 21, 'base', 450.00),
        jsonb_build_object('position', 2, 'description', 'Informe de mejoras con plan de acción',
          'quantity', 1.00, 'unit_price', 320.75, 'vat_rate', 21, 'base', 320.75)
      )
    );
    update public.quotes set status = 'accepted' where id = v_quote_id;

    select id into v_client_id from public.clients
    where user_id = v_user_id and tax_id = 'B87654328';

    v_issue_date := greatest(current_date - 12, v_year_start);
    v_quote_id := public.save_quote(
      null, v_client_id, v_issue_date, v_issue_date + 30, 0,
      null,
      1174.35, 202.57, 0.00, 1376.92,
      jsonb_build_array(
        jsonb_build_object('position', 0, 'description', 'Diseño de carta y etiquetas de producto',
          'quantity', 1.00, 'unit_price', 380.00, 'vat_rate', 21, 'base', 380.00),
        jsonb_build_object('position', 1, 'description', 'Impresión de cartas plastificadas',
          'quantity', 500.00, 'unit_price', 0.85, 'vat_rate', 21, 'base', 425.00),
        jsonb_build_object('position', 2, 'description', 'Cáterin para la presentación de la nueva carta (por persona)',
          'quantity', 25.00, 'unit_price', 12.50, 'vat_rate', 10, 'base', 312.50),
        jsonb_build_object('position', 3, 'description', 'Manual de buenas prácticas de obrador (libro impreso)',
          'quantity', 3.00, 'unit_price', 18.95, 'vat_rate', 4, 'base', 56.85)
      )
    );
    update public.quotes set status = 'sent' where id = v_quote_id;

    select id into v_client_id from public.clients
    where user_id = v_user_id and tax_id = '12345678Z';

    v_issue_date := current_date;
    perform public.save_quote(
      null, v_client_id, v_issue_date, v_issue_date + 30, 7,
      'Pendiente de confirmar las horas de auditoría.',
      429.99, 52.50, 30.10, 452.39,
      jsonb_build_array(
        jsonb_build_object('position', 0, 'description', 'Auditoría de la web y del posicionamiento (horas)',
          'quantity', 1.50, 'unit_price', 33.33, 'vat_rate', 21, 'base', 50.00),
        jsonb_build_object('position', 1, 'description', 'Licencia anual de la herramienta de analítica',
          'quantity', 1.00, 'unit_price', 199.99, 'vat_rate', 21, 'base', 199.99),
        jsonb_build_object('position', 2, 'description', 'Curso de formación bonificado (exento de IVA)',
          'quantity', 2.00, 'unit_price', 90.00, 'vat_rate', 0, 'base', 180.00)
      )
    );
  end if;

  if not exists (select 1 from public.invoices where user_id = v_user_id) then
    perform private.seed_demo_invoices();

    select * into v_quote from public.quotes
    where user_id = v_user_id and status = 'accepted'
    order by number
    limit 1;

    if found then
      select jsonb_agg(
               jsonb_build_object(
                 'position', ql.position, 'description', ql.description,
                 'quantity', ql.quantity, 'unit_price', ql.unit_price,
                 'vat_rate', ql.vat_rate, 'base', ql.base)
               order by ql.position)
      into v_lines
      from public.quote_lines ql
      where ql.quote_id = v_quote.id;

      perform public.save_invoice(
        null, v_quote.client_id, v_quote.id, 30, v_quote.irpf_rate, v_quote.notes,
        v_quote.subtotal, v_quote.vat_total, v_quote.irpf_total, v_quote.total,
        v_lines
      );
    end if;
  end if;
end;
$$;

revoke execute on function public.seed_demo_data() from public, anon;
grant execute on function public.seed_demo_data() to authenticated;
