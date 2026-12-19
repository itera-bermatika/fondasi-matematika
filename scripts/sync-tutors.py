"""Attach one shared tutor to every reading and chapter enrichment, without runtime fetches."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
START, END = '<!-- foundation-tutor:start -->', '<!-- foundation-tutor:end -->'
VERSION = '20261214-quota-50'
TUTOR_VERSION = 'math-notation-v2'


def render(source, page, config):
    block = re.compile(re.escape(START) + r'[\s\S]*?' + re.escape(END))
    if source.count(START) != source.count(END) or source.count(START) > 1:
        raise ValueError(page + ': invalid generated tutor markers')
    source = block.sub('', source)
    # Migrate the two original tutor-only tails; preserve all reading content and scripts.
    if page in ('bilangan.html', 'pangkat-akar.html'):
        legacy = re.search(r'<button\b[^>]*\bid="(?:tutor-toggle-btn|tutor-fab)"', source)
        if legacy:
            end = source.rfind('</body>')
            if end < legacy.start() or '</footer>' not in source[:legacy.start()]:
                raise ValueError(page + ': legacy tutor must follow the footer')
            source = source[:legacy.start()] + source[end:]
            source = re.sub(r'<!-- Antarmuka AI Guided Tutor[\s\S]*?-->\s*', '', source)
    source = re.sub(r'<link\b[^>]*href="tutor\.css(?:\?[^"]*)?"[^>]*>', '', source)
    source = re.sub(r'<script\b[^>]*src="(?:tutor|tutor-ui)\.js(?:\?[^"]*)?"[^>]*></script>', '', source)
    source = re.sub(r'src="equations\.js(?:\?[^"]*)?"', f'src="equations.js?v={VERSION}"', source)
    assets = (f'<link rel="stylesheet" href="tutor.css?v={VERSION}">'
              f'<script defer src="tutor.js?v={TUTOR_VERSION}"></script>'
              f'<script defer src="tutor-ui.js?v={VERSION}"></script>')
    # Keep navigation.css last, so the two independent generators remain idempotent.
    anchor = (r'<script defer src="reading-completion\.js[^\"]*"></script>'
              if 'src="reading-completion.js' in source else r'<link rel="stylesheet" href="navigation\.css[^\"]*">')
    source, count = re.subn(anchor, lambda m: assets + m[0], source, count=1)
    if count != 1:
        raise ValueError(page + ': shared navigation stylesheet missing')
    encoded = json.dumps(config, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('>', '\\u003e').replace('&', '\\u0026')
    markup = (START + '<div id="foundation-tutor-root" data-no-equation hidden></div>'
              '<script id="foundation-tutor-config" type="application/json">' + encoded + '</script>' + END)
    return source.replace('</body>', markup + '</body>')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    registry = json.loads((ROOT / 'tutor-topics.json').read_text(encoding='utf-8'))
    order = json.loads((ROOT / 'reading-order.json').read_text(encoding='utf-8'))
    if [t['href'] for t in registry['lessons']] != [t['href'] for t in order['lessons']]:
        raise ValueError('Tutor topics must cover the canonical reading order exactly')
    if [t['title'] for t in registry['lessons']] != [t['title'] for t in order['lessons']]:
        raise ValueError('Tutor titles differ from reading-order.json')
    if [t['id'] for t in registry['enrichment']] != ['bab-' + str(i) for i in range(1, 19)]:
        raise ValueError('Enrichment must cover all 18 chapters')
    for topic in registry['lessons'] + registry['enrichment']:
        if not isinstance(topic['context'], str) or not 80 <= len(topic['context']) <= 1500:
            raise ValueError('Missing or oversized context: ' + topic['title'])
    common = {'profile': registry['profile'], 'workerUrl': registry['workerUrl']}
    configs = {}
    for topic in registry['lessons']:
        page = urlsplit(topic['href']).path
        configs[page] = {**common, 'readingOnly': page == 'index.html', 'topic': {
            'id': page.removesuffix('.html'), 'title': topic['title'], 'context': topic['context'], 'storageId': page}}
    configs['pengayaan-buku.html'] = {**common, 'topics': [
        {**topic, 'storageId': 'pengayaan-buku.html#' + topic['id']} for topic in registry['enrichment']]}
    stale = []
    for page, config in configs.items():
        path = DIST / page
        source = path.read_text(encoding='utf-8')
        result = render(source, page, config)
        if source != result:
            stale.append(page)
            if not args.check:
                path.write_text(result, encoding='utf-8')
    if args.check and stale:
        raise SystemExit('Stale tutors: ' + ', '.join(stale))
    print(f'OK: {len(registry["lessons"])} reading tutors, 18 enrichment contexts; {len(stale)} pages ' + ('need update.' if args.check else 'updated.'))


if __name__ == '__main__':
    main()
