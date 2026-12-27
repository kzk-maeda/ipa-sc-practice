// Shared with the on-device OCR picker. Never bundle questions or answers here.
import type { Category } from '../corpus/catalog'

type Entry = { term: string; full_name: string; category: Category; sense: string; aliases: string[] }
function entry(category: Category, term: string, full_name: string, aliases: string[] = [], sense = ''): Entry {
  return { term, full_name, category, sense, aliases: [term, full_name, ...aliases] }
}
const entries = [
  entry('auth_crypto', 'RA', 'Registration Authority', ['登録局'], 'PKI'),
  entry('network', 'RA', 'Router Advertisement', ['ルータ広告', 'ルーター広告'], 'IPv6'),
  entry('auth_crypto', 'CA', 'Certification Authority', ['認証局', 'Certificate Authority']),
  entry('auth_crypto', 'PKI', 'Public Key Infrastructure', ['公開鍵基盤']),
  entry('auth_crypto', 'CRL', 'Certificate Revocation List', ['証明書失効リスト']),
  entry('auth_crypto', 'PQC', 'Post-Quantum Cryptography', ['耐量子計算機暗号']),
  entry('auth_crypto', 'TLS', 'Transport Layer Security'),
  entry('systems', 'LRU', 'Least Recently Used'),
  entry('systems', 'LFU', 'Least Frequently Used'),
  entry('systems', 'FIFO', 'First In First Out', ['先入れ先出し']),
  entry('systems', 'LIFO', 'Last In First Out', ['後入れ先出し']),
  entry('systems', 'CPI', 'Cycles Per Instruction', [], 'CPU'),
  entry('project', 'CPI', 'Cost Performance Index', ['コスト効率指数'], 'EVM'),
  entry('systems', 'MTBF', 'Mean Time Between Failures', ['平均故障間隔']),
  entry('systems', 'MTTR', 'Mean Time To Repair', ['平均修復時間']),
  entry('network', 'PoE', 'Power over Ethernet'),
  entry('network_defense', 'DoS', 'Denial of Service', ['サービス妨害攻撃']),
  entry('network_defense', 'DDoS', 'Distributed Denial of Service', ['分散型サービス妨害攻撃']),
  entry('network', 'IPアドレス', 'IP address', ['IP アドレス']),
  entry('network', 'DNS', 'Domain Name System'),
  entry('network', 'HTTP', 'Hypertext Transfer Protocol'),
  entry('network', 'IPsec', 'IP Security'),
  entry('network_defense', 'DKIM', 'DomainKeys Identified Mail'),
  entry('network_defense', 'SPF', 'Sender Policy Framework'),
  entry('secure_development', 'CSRF', 'Cross-Site Request Forgery', ['クロスサイトリクエストフォージェリ']),
  entry('secure_development', 'XSS', 'Cross-Site Scripting', ['クロスサイトスクリプティング']),
  entry('secure_development', 'SBOM', 'Software Bill of Materials', ['ソフトウェア部品表']),
  entry('incident_response', 'PSIRT', 'Product Security Incident Response Team'),
  entry('incident_response', 'CSIRT', 'Computer Security Incident Response Team'),
  entry('security_operations', 'CSPM', 'Cloud Security Posture Management'),
  entry('strategy', 'SOA', 'Service Oriented Architecture', ['サービス指向アーキテクチャ']),
  entry('service', 'SLA', 'Service Level Agreement', ['サービスレベル合意書']),
  entry('database', 'DBMS', 'Database Management System', ['データベース管理システム']),
]
const key = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const aliases = new Map<string, Entry[]>()
for (const item of entries) {
  for (const name of item.aliases) aliases.set(key(name), [...aliases.get(key(name)) ?? [], item])
}

export function identify(term: string, sense = '', context = '') {
  const matches = aliases.get(key(term)) ?? []
  const hints = matches.filter(e => sense ? key(sense) === key(e.sense) : matches.length === 1 ||
    e.aliases.slice(1).concat(e.sense).some(alias => key(context).includes(key(alias))))
  if (hints.length === 1) {
    const { term, sense, full_name, category } = hints[0]
    return { term, sense, full_name, category }
  }
  return { term, sense, full_name: '', category: 'unclassified' }
}

// Prefer the longest spelling and match ASCII abbreviations at word boundaries.
const escapePattern = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const spellings = [...aliases.keys()].sort((a, b) => b.length - a.length)
const dictionary = new RegExp(spellings.map(s => /^[a-z]/.test(s) ? '(?<![a-z0-9])' + escapePattern(s) + '(?![a-z0-9])' : escapePattern(s)).join('|'), 'gi')
const terms = /(?<![A-Za-z0-9])[A-Z][A-Z0-9]{1,15}(?![A-Za-z0-9])|[ァ-ヴー]{3,24}/g
const ignore = /^(?:[A-Z]\d+|デジタル|セット|ABC|AND|OR|NOT|ON|DELETE|CASCADE|SELECT|WHERE|FROM|NULL|TRUE|FALSE|ページ|バイト|ビット|データ|テスト|ブロック|モデル|サービス|リスト|タイプ|システム|パターン|アプローチ|ネットワーク|プログラム|コンピュータ|ファイル|ソフトウェア|ユーザ|ユーザー|サーバ|サーバー|クライアント)$/

export function extract(text: string, context = text) {
  // Japanese OCR can join a choice label directly to the first noun.
  const plain = text.normalize('NFKC')
    .replace(/^[ \t]*[アイウエ](?=サーバ|クライアント|ブラウザ|ネットワーク|パケット|データベース)/gm, '')
    .replace(/\s+/g, ' ')
  const results = new Map<string, ReturnType<typeof identify>>()
  const add = (raw: string) => {
    const word = identify(raw, '', context)
    // For ambiguous abbreviations offer both senses for explicit selection.
    const options = aliases.get(key(raw)) ?? []
    const choices = !word.sense && options.length > 1 ? options.map(e => identify(raw, e.sense)) : [word]
    for (const choice of choices) results.set(JSON.stringify([choice.term, choice.sense]), choice)
  }
  const rest = plain.replace(dictionary, term => { add(term); return ' ' })
  for (const term of rest.match(terms) ?? []) if (!ignore.test(term)) add(term)
  return [...results.values()].slice(0, 24)
}
