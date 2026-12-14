"""Check rollout coverage and reject missing or stale per-topic tutor configuration."""
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]

def config(page):
    return json.loads(re.search(r'<script id="foundation-tutor-config" type="application/json">([\s\S]*?)</script>',page)[1])

class RolloutTests(unittest.TestCase):
    def test_all_readings_have_one_shared_tutor_and_their_own_context(self):
        topics=json.loads((ROOT/'tutor-topics.json').read_text(encoding='utf-8'))
        order=json.loads((ROOT/'reading-order.json').read_text(encoding='utf-8'))
        self.assertEqual([t['href'] for t in topics['lessons']],[t['href'] for t in order['lessons']])
        self.assertEqual(len({t['context'] for t in topics['lessons']}),len(order['lessons']))
        ids=set()
        for topic in topics['lessons']:
            name=topic['href'].split('#')[0]
            page=(ROOT/'dist'/name).read_text(encoding='utf-8')
            with self.subTest(page=name):
                cfg=config(page)
                self.assertEqual(cfg['profile'],'foundation')
                self.assertEqual(cfg['topic']['title'],topic['title'])
                self.assertEqual(cfg['topic']['context'],topic['context'])
                self.assertEqual(cfg['topic']['storageId'],name)
                self.assertEqual(cfg['readingOnly'],name=='index.html')
                self.assertEqual(page.count('id="foundation-tutor-root"'),1)
                for asset in ['tutor.js','tutor-ui.js','tutor.css']:
                    self.assertEqual(len(re.findall(r'(?:src|href)="'+re.escape(asset)+r'\?',page)),1)
                self.assertNotIn('new GuidedMathTutor(',page)
                self.assertNotIn('mathTutor.handleSend',page)
                ids.add(cfg['topic']['storageId'])
        self.assertEqual(len(ids),51)

    def test_enrichment_has_18_isolated_contexts_and_utilities_are_not_readings(self):
        page=(ROOT/'dist/pengayaan-buku.html').read_text(encoding='utf-8');cfg=config(page)
        self.assertEqual([t['id'] for t in cfg['topics']],['bab-'+str(i) for i in range(1,19)])
        self.assertEqual(len({t['storageId'] for t in cfg['topics']}),18)
        for t in cfg['topics']:
            self.assertEqual(t['storageId'],'pengayaan-buku.html#'+t['id'])
            self.assertIn('penggeser',t['context'])
        for name in ['peta-buku.html','uji-coba.html']:
            self.assertNotIn('foundation-tutor-root',(ROOT/'dist'/name).read_text(encoding='utf-8'))

    def test_checker_rejects_a_context_copied_from_another_topic(self):
        with tempfile.TemporaryDirectory(prefix='.tutor-rollout-test-',dir=ROOT) as temp:
            target=Path(temp);self.assertEqual(target.resolve().parent,ROOT.resolve())
            (target/'dist').mkdir();(target/'scripts').mkdir()
            for page in (ROOT/'dist').glob('*.html'):shutil.copyfile(page,target/'dist'/page.name)
            for name in ['tutor-topics.json','reading-order.json','scripts/sync-tutors.py']:shutil.copyfile(ROOT/name,target/name)
            run=lambda:subprocess.run([sys.executable,str(target/'scripts/sync-tutors.py'),'--check'],capture_output=True,text=True,encoding='utf-8',timeout=25)
            self.assertEqual(run().returncode,0)
            path=target/'dist/fungsi-invers.html';page=path.read_text(encoding='utf-8');cfg=config(page);cfg['topic']['context']='Konteks bilangan yang keliru untuk fungsi invers.'
            page=re.sub(r'(<script id="foundation-tutor-config" type="application/json">)[\s\S]*?(</script>)',lambda m:m[1]+json.dumps(cfg,ensure_ascii=False,separators=(',',':'))+m[2],page)
            path.write_text(page,encoding='utf-8');result=run();self.assertNotEqual(result.returncode,0);self.assertIn('fungsi-invers.html',result.stderr)

if __name__=='__main__':unittest.main()
