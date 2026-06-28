/* @meta
{
  "name": "youdao/translate",
  "description": "有道翻译/词典，无需登录，支持中英互译，返回翻译/音标/释义/例句/近义词",
  "domain": "dict.youdao.com",
  "args": {
    "query": {"required": true, "description": "待翻译的单词或句子（中文或英文均可）"}
  },
  "readOnly": true,
  "example": "bws site youdao/translate \"hello world\""
}
*/

async function(args) {
  if (!args.query) return { error: 'Missing argument: query', hint: 'Usage: bws site youdao/translate <text>' };

  const q    = args.query.trim();
  const resp = await fetch('https://dict.youdao.com/jsonapi_s?doctype=json&jsonversion=4&q=' + encodeURIComponent(q), { credentials: 'include' });
  if (!resp.ok) return { error: 'HTTP ' + resp.status };

  const d      = await resp.json();
  const result = { query: q, language: d.meta?.guessLanguage || null };

  // 句子翻译
  if (d.fanyi?.tran) {
    result.translation = { type: d.fanyi.type || null, result: d.fanyi.tran };
  }

  // 音标
  if (d.simple?.word?.[0]) {
    const w = d.simple.word[0];
    const phonetic = {};
    if (w.usphone) phonetic.us = w.usphone;
    if (w.ukphone) phonetic.uk = w.ukphone;
    if (w.phone)   phonetic.pinyin = w.phone;
    if (Object.keys(phonetic).length) result.phonetic = phonetic;
  }

  // 英汉释义
  if (d.ec?.word?.trs) {
    result.definitions = d.ec.word.trs.map(t => ({ pos: t.pos || '', meaning: t.tran || '' }));
    if (d.ec.exam_type)  result.examTypes  = d.ec.exam_type;
    if (d.ec.word.wfs)   result.wordForms  = d.ec.word.wfs.map(f => ({ type: f.wf.name, value: f.wf.value }));
  }

  // 汉英释义
  if (d.ce?.word?.trs) {
    result.definitions = d.ce.word.trs.map(t => ({ word: t['#text'] || '', meaning: t['#tran'] || '' }));
  }

  // 网络释义
  if (d.web_trans?.['web-translation']) {
    result.webTranslations = d.web_trans['web-translation'].slice(0, 5).map(item => ({
      key:    item.key,
      values: (item.trans || []).map(t => t.value).filter(Boolean),
    }));
  }

  // 常见短语
  if (d.phrs?.phrs) {
    result.phrases = d.phrs.phrs.slice(0, 6).map(p => ({ phrase: p.headword, meaning: p.translation }));
  }

  // 双语例句
  if (d.blng_sents_part?.['sentence-pair']) {
    result.examples = d.blng_sents_part['sentence-pair'].slice(0, 5).map(s => ({
      en: (s.sentence || '').replace(/<[^>]+>/g, ''),
      zh: (s['sentence-translation'] || '').replace(/<[^>]+>/g, ''),
    }));
  }

  // 近义词
  if (d.syno?.synos) {
    result.synonyms = d.syno.synos.slice(0, 4).map(s => ({
      pos:   s.pos || '',
      words: (s.ws || []).map(w => w.w),
    }));
  }

  // 词源
  if (d.etym?.etyms?.zh) {
    result.etymology = d.etym.etyms.zh.map(e => e.value || e).join(' ');
  }

  return result;
}
