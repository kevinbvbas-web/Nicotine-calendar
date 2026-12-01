# Никотиновый календарь

Веб-календарь для учета сигарет и спрея Никоретте. Работает на GitHub Pages / любом статическом хостинге.

## Возможности

- **Календарь**: отметки по дням, добавление записей (тип, время, количество/дозы, заметка), статистика за день и месяц.
- **Графики**: динамика за последние 14 дней и 6 месяцев, сводка.
- **Аккаунт и синхронизация** (опционально, через Supabase): регистрация/вход, личный кабинет, синхронизация между устройствами.
- **Резервная копия**: экспорт/импорт JSON.
- Локальный режим: без настройки Supabase данные сохраняются в `localStorage` на устройстве.

## Файлы

- `index.html` — разметка
- `styles.css` — стили
- `app.js` — логика приложения
- `config.js` — конфигурация Supabase (заполнить для синхронизации)
- `manifest.webmanifest`, `icon.svg` — PWA/иконка

## Быстрый старт (только локально)

1. Залейте файлы в репозиторий GitHub.
2. Включите **Settings → Pages → Deploy from a branch → main / (root)**.
3. Откройте ссылку вида `https://<user>.github.io/<repo>/` в Safari на iPhone.
4. **Поделиться → На экран «Домой»**.

В этом режиме данные сохраняются только на этом устройстве/браузере.

## Включение учетных записей и синхронизации (Supabase)

Для входа/регистрации и синхронизации между устройствами нужен бесплатный бэкенд. Ниже — настройка Supabase.

### 1. Создайте проект Supabase

1. Зайдите на [supabase.com](https://supabase.com) и создайте бесплатный проект.
2. В **Project Settings → API** скопируйте:
   - **Project URL**
   - **anon public key**

### 2. Заполните `config.js`

```js
window.APP_CONFIG = {
  SUPABASE_URL: 'https://ВАШ-ПРОЕКТ.supabase.co',
  SUPABASE_ANON_KEY: 'ВАШ_ANON_KEY'
};
```

Закоммитьте и запушьте изменение в репозиторий.

### 3. Создайте таблицу и политики доступа

В Supabase откройте **SQL Editor** и выполните:

```sql
create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  type text not null check (type in ('cigarette', 'spray')),
  time text not null,
  amount integer not null check (amount between 1 and 99),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists entries_user_date_idx on public.entries(user_id, date);

alter table public.entries enable row level security;

create policy "Users can read own entries"
  on public.entries for select
  using (auth.uid() = user_id);

create policy "Users can insert own entries"
  on public.entries for insert
  with check (auth.uid() = user_id);

create policy "Users can update own entries"
  on public.entries for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own entries"
  on public.entries for delete
  using (auth.uid() = user_id);
```

### 4. Настройте Auth

В Supabase: **Authentication → Providers → Email** — включите Email.  
Для простого старта можно отключить подтверждение email в **Authentication → Providers → Email → Confirm email** (иначе пользователю нужно будет подтверждать почту).

В **Authentication → URL Configuration** добавьте URL вашего сайта в **Site URL / Redirect URLs**, например:
`https://kevinbvbas-web.github.io/Nicotine-calendar/`

### 5. Готово

Откройте сайт, перейдите во вкладку **Профиль**, создайте аккаунт и войдите. Записи будут синхронизироваться через облако и будут доступны на других устройствах под тем же аккаунтом.

## Как работает синхронизация

- При первом входе, если в облаке пусто, а локально есть записи — локальные записи загружаются в аккаунт.
- При добавлении/удалении запись сохраняется локально и отправляется в Supabase.
- Кнопка «Синхронизировать сейчас» подтягивает актуальные данные из облака.

## Важно

- **Без Supabase** данные живут только в браузере устройства. Очистка данных сайта удалит записи — используйте экспорт JSON.
- **С Supabase** у каждого пользователя свои записи (RLS), другие пользователи их не видят.
- `anon key` — публичный ключ, его безопасно хранить в фронтенде; безопасность обеспечивается Row Level Security в базе.