// Keep IDs stable. Course progress and launcher pins use the ID, not the label.
export default [
  {
    id:'adjectives', type:'course', title:'形容詞の語法', subject:'英語', category:'英文法',
    icon:'lang', color:0, count:102, questions:305,
    dir:'english/adjectives',
    topics:['形容詞の位置','形容詞の語順','位置で変わる意味','感情を表す形容詞','人・物を主語にする構文','形容詞と that 節','紛らわしい形容詞','the ＋ 形容詞','数量形容詞','数量表現','名詞との組み合わせ','その他の重要語法']
  },
  {id:'study-time', type:'app', title:'勉強タイマー', subject:'学習ツール', category:'時間記録',
    href:'./tools/study-time/index.html', icon:'stopwatch', color:4,
    topics:['勉強時間','学習時間','ストップウォッチ','カレンダー','統計','Study Ledger']},
  {id:'review', type:'utility', title:'復習リスト', subject:'学習ツール', icon:'review', color:1},
  {id:'stars', type:'utility', title:'しおり', subject:'学習ツール', icon:'save', color:2},
  {id:'history', type:'utility', title:'学習記録', subject:'学習ツール', icon:'chart', color:3}
]
