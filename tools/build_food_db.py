#!/usr/bin/env python3
"""Сборка локальной базы продуктов из выгрузки Open Food Facts.

Использование:
  python3 tools/build_food_db.py openfoodfacts-products.jsonl.gz
  python3 tools/build_food_db.py en.openfoodfacts.org.products.csv.gz --prefix-len 3

Вход: CSV (табуляция) или JSONL, можно в .gz. Выгрузки лежат на
https://world.openfoodfacts.org/data

Выход (по умолчанию data/foods/):
  <префикс>.json.gz — сжатый JSON-словарь с записями продуктов
  index.json      — версия, источник, список файлов (по нему офлайн-кэш знает, что скачать)

Фильтры:
  страна из списка ИЛИ штрихкод с «российским» префиксом (460–469, 481, 487 и др.) ИЛИ код из --keep;
  есть штрихкод, название и калории на 100 г;
  выбрасываются: ккал > 900, сумма Б+Ж+У > 100 г, пустые названия, нечисловые коды.
"""
import argparse, csv, gzip, io, json, os, re, sys, time

COUNTRIES = {
    'en:russia', 'en:belarus', 'en:kazakhstan', 'en:ukraine', 'en:armenia', 'en:georgia',
    'en:azerbaijan', 'en:kyrgyzstan', 'en:uzbekistan', 'en:tajikistan', 'en:moldova', 'en:turkmenistan',
}
# GS1-префиксы: 460–469 Россия, 481 Беларусь, 487 Казахстан, 482 Украина, 485 Армения,
# 486 Грузия, 476 Азербайджан, 479 Кыргызстан (ранее), 478 Узбекистан, 484 Молдова
RU_PREFIXES = tuple(str(x) for x in range(460, 470)) + ('481', '482', '484', '485', '486', '487', '476', '478', '479')

# поля продукта -> короткие ключи приложения (совпадают с полями формы: k p f c fi su sa sf)
NUM_FIELDS = [('k', 'energy-kcal_100g'), ('p', 'proteins_100g'), ('f', 'fat_100g'), ('c', 'carbohydrates_100g'),
              ('fi', 'fiber_100g'), ('su', 'sugars_100g'), ('sa', 'salt_100g'), ('sf', 'saturated-fat_100g')]


def open_text(path):
    if path.endswith('.gz'):
        return io.TextIOWrapper(gzip.open(path, 'rb'), encoding='utf-8', errors='replace', newline='')
    return open(path, 'r', encoding='utf-8', errors='replace', newline='')


def read_rows(path):
    """Отдаёт словари с плоскими ключами OFF."""
    name = path.lower().replace('.gz', '')
    if name.endswith('.jsonl') or name.endswith('.ndjson'):
        with open_text(path) as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                nu = o.get('nutriments') or {}
                row = {
                    'code': o.get('code') or o.get('_id'),
                    'product_name': o.get('product_name_ru') or o.get('product_name'),
                    'brands': o.get('brands'),
                    'countries_tags': ','.join(o.get('countries_tags') or []),
                    'quantity': o.get('quantity'),
                    'serving_size': o.get('serving_size'),
                }
                for _, key in NUM_FIELDS:
                    row[key] = nu.get(key)
                if row[NUM_FIELDS[0][1]] is None and nu.get('energy_100g') is not None:
                    try:
                        row[NUM_FIELDS[0][1]] = float(nu['energy_100g']) / 4.184
                    except (TypeError, ValueError):
                        pass
                yield row
    elif name.endswith('.csv') or name.endswith('.tsv'):
        csv.field_size_limit(1 << 24)
        with open_text(path) as fh:
            for row in csv.DictReader(fh, delimiter='\t'):
                yield row
    else:
        sys.exit('Неизвестный формат: нужен .csv/.tsv или .jsonl (можно .gz). Parquet сначала переведи в JSONL или CSV.')


def num(v):
    if v is None or v == '':
        return None
    try:
        x = float(str(v).replace(',', '.'))
    except ValueError:
        return None
    return x if x == x and abs(x) != float('inf') else None


def r(x, d=1):
    x = round(x, d)
    return int(x) if x == int(x) else x


def clean_text(t, n):
    t = re.sub(r'\s+', ' ', str(t or '')).strip()
    return t[:n]


def convert(row, keep, countries, prefixes):
    code = re.sub(r'\D', '', str(row.get('code') or ''))
    if not 8 <= len(code) <= 14:
        return None
    name = clean_text(row.get('product_name'), 60)
    if not name:
        return None
    tags = str(row.get('countries_tags') or row.get('countries') or '').lower()
    in_country = any(c in tags for c in countries)
    if not (in_country or code.startswith(prefixes) or code in keep):
        return None
    vals = {k: num(row.get(src)) for k, src in NUM_FIELDS}
    if vals['k'] is None:
        return None
    # явные ошибки
    for k, v in vals.items():
        if v is not None and (v < 0 or v > (900 if k == 'k' else 100)):
            return None
    if (vals['p'] or 0) + (vals['f'] or 0) + (vals['c'] or 0) > 100.5:
        return None
    rec = {'n': name}
    br = clean_text(str(row.get('brands') or '').split(',')[0], 40)
    if br:
        rec['br'] = br
    for k, _ in NUM_FIELDS:
        if vals[k] is not None:
            rec[k] = r(vals[k], 0 if k == 'k' else 2 if k in ('sa', 'sf', 'su', 'fi') else 1)
    qty = clean_text(row.get('serving_size') or row.get('quantity'), 24)
    if qty:
        rec['qty'] = qty
    return code, rec


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('src', help='выгрузка Open Food Facts (.csv/.jsonl, можно .gz)')
    ap.add_argument('--out', default='data/foods', help='куда писать файлы (по умолчанию data/foods)')
    ap.add_argument('--prefix-len', type=int, default=3, choices=(3, 4), help='длина префикса штрихкода в имени файла')
    ap.add_argument('--countries', default=','.join(sorted(COUNTRIES)), help='теги стран через запятую')
    ap.add_argument('--keep', default='', help='файл со штрихкодами (по одному в строке), которые брать независимо от страны')
    ap.add_argument('--all-countries', action='store_true', help='не фильтровать по стране и префиксу (база будет большой)')
    a = ap.parse_args()

    countries = {c.strip().lower() for c in a.countries.split(',') if c.strip()}
    keep = set()
    if a.keep:
        with open(a.keep, encoding='utf-8') as fh:
            keep = {re.sub(r'\D', '', l) for l in fh if l.strip()}
    prefixes = ('',) if a.all_countries else RU_PREFIXES
    if a.all_countries:
        countries = {''}

    buckets, seen, bad = {}, 0, 0
    for row in read_rows(a.src):
        seen += 1
        res = convert(row, keep, countries, prefixes)
        if not res:
            bad += 1
            continue
        code, rec = res
        buckets.setdefault(code[:a.prefix_len], {})[code] = rec
    kept = sum(len(b) for b in buckets.values())
    if not kept:
        sys.exit('Ни одной записи не прошло фильтры. Проверь формат файла и список стран.')

    os.makedirs(a.out, exist_ok=True)
    for f in os.listdir(a.out):  # убрать старые файлы, чтобы не оставались устаревшие записи
        if re.fullmatch(r'\d+\.json(?:\.gz)?', f) or f == 'index.json':
            os.remove(os.path.join(a.out, f))
    files, total, search_catalog = [], 0, {}
    for pre, items in sorted(buckets.items()):
        p = os.path.join(a.out, pre + '.json.gz')
        with gzip.open(p, 'wt', encoding='utf-8', newline='', compresslevel=9) as fh:
            json.dump(items, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        files.append(pre + '.json.gz')
        total += os.path.getsize(p)
        search_catalog.update(items)
    search_file = 'products.json.gz'
    search_path = os.path.join(a.out, search_file)
    with gzip.open(search_path, 'wt', encoding='utf-8', newline='', compresslevel=9) as fh:
        json.dump(search_catalog, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    search_bytes = os.path.getsize(search_path)
    ver = time.strftime('%Y%m%d')
    with open(os.path.join(a.out, 'index.json'), 'w', encoding='utf-8') as fh:
        json.dump({'v': ver, 'n': kept, 'pl': a.prefix_len, 'src': 'Open Food Facts (ODbL)', 'gzip': True, 'bytes': total + search_bytes, 'search': search_file, 'searchN': kept, 'searchBytes': search_bytes, 'files': files}, fh, ensure_ascii=False, separators=(',', ':'))
    print('Прочитано записей: %d, оставлено: %d, файлов штрихкода: %d, файл поиска: %.1f МБ, общий сжатый размер: %.1f МБ' % (seen, kept, len(files), search_bytes / 1048576, (total + search_bytes) / 1048576))
    print('Версия базы: %s. Подними версию кэша в sw.js и обнови файлы в репозитории.' % ver)


if __name__ == '__main__':
    main()
