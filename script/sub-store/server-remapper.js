// Example: format={abbr}-{index}-{subName}
const format = $arguments.format || "{abbr} {index}";

const COUNTRIES = [
  { key: "Australia",     abbr: "AU", flag: "🇦🇺", ch: "澳大利亚", en: "Australia" },
  { key: "Canada",        abbr: "CA", flag: "🇨🇦", ch: "加拿大",   en: "Canada" },
  { key: "HongKong",      abbr: "HK", flag: "🇭🇰", ch: "香港",     en: "Hong Kong" },
  { key: "Japan",         abbr: "JP", flag: "🇯🇵", ch: "日本",     en: "Japan" },
  { key: "Singapore",     abbr: "SG", flag: "🇸🇬", ch: "新加坡",   en: "Singapore" },
  { key: "SouthKorea",    abbr: "KR", flag: "🇰🇷", ch: "韩国",     en: "South Korea" },
  { key: "Taiwan",        abbr: "TW", flag: "🇹🇼", ch: "台湾",     en: "Taiwan" },
  { key: "UnitedKingdom", abbr: "UK", flag: "🇬🇧", ch: "英国",     en: "United Kingdom" },
  { key: "UnitedStates",  abbr: "US", flag: "🇺🇸", ch: "美国",     en: "United States" },

  // { key: "Argentina",     abbr: "AR", flag: "🇦🇷", ch: "阿根廷",   en: "Argentina" },
  // { key: "Brazil",        abbr: "BR", flag: "🇧🇷", ch: "巴西",     en: "Brazil" },
  // { key: "Chile",         abbr: "CL", flag: "🇨🇱", ch: "智利",     en: "Chile" },
  // { key: "Dubai",         abbr: "AE", flag: "🇦🇪", ch: "迪拜",     en: "Dubai" },
  // { key: "Egypt",         abbr: "EG", flag: "🇪🇬", ch: "埃及",     en: "Egypt" },
  // { key: "France",        abbr: "FR", flag: "🇫🇷", ch: "法国",     en: "France" },
  // { key: "Germany",       abbr: "DE", flag: "🇩🇪", ch: "德国",     en: "Germany" },
  // { key: "India",         abbr: "IN", flag: "🇮🇳", ch: "印度",     en: "India" },
  // { key: "Israel",        abbr: "IL", flag: "🇮🇱", ch: "以色列",   en: "Israel" },
  // { key: "Italy",         abbr: "IT", flag: "🇮🇹", ch: "意大利",   en: "Italy" },
  // { key: "Malaysia",      abbr: "MY", flag: "🇲🇾", ch: "马来西亚", en: "Malaysia" },
  // { key: "Mexico",        abbr: "MX", flag: "🇲🇽", ch: "墨西哥",   en: "Mexico" },
  // { key: "Netherlands",   abbr: "NL", flag: "🇳🇱", ch: "荷兰",     en: "Netherlands" },
  // { key: "Russia",        abbr: "RU", flag: "🇷🇺", ch: "俄罗斯",   en: "Russia" },
  // { key: "SouthAfrica",   abbr: "ZA", flag: "🇿🇦", ch: "南非",     en: "South Africa" },
  // { key: "Spain",         abbr: "ES", flag: "🇪🇸", ch: "西班牙",   en: "Spain" },
  // { key: "Switzerland",   abbr: "CH", flag: "🇨🇭", ch: "瑞士",     en: "Switzerland" },
  // { key: "Thailand",      abbr: "TH", flag: "🇹🇭", ch: "泰国",     en: "Thailand" },
  // { key: "Turkey",        abbr: "TR", flag: "🇹🇷", ch: "土耳其",   en: "Turkey" },

  { key: "Other",         abbr: "OT", flag: "🌐", ch: "其他",     en: "Other Country" },
];

const byAbbr = {};
const byFlag = {};
const byZh   = {};
const byEn   = {};

for (const c of COUNTRIES) {
  byAbbr[c.abbr] = c;
  byFlag[c.flag] = c;
  byZh[c.ch]     = c;
  byEn[c.en]     = c;
}

const countryMaps = [byAbbr, byZh, byFlag, byEn];

const nameclear = /(套餐|到期|有效|剩余|版本|已用|过期|失联|测试|官方|网址|备用|群|TEST|客服|网站|获取|订阅|流量|机场|下次|官址|联系|邮箱|工单|学术|USE|USED|TOTAL|EXPIRE|EMAIL)/i;

function nameClear(proxies) {
  return proxies.filter((proxy) => !nameclear.test(String(proxy.name || "")));
}

function getCountryCodeFromName(name) {
  name = String(name || "");
  for (const m of countryMaps) {
    for (const key of Object.keys(m)) {
      if (name.includes(key)) {
        return m[key].abbr;
      }
    }
  }

  return "OT";
}

function formatName(proxy, country, index) {
  const values = {
    flag: country.flag,
    abbr: country.abbr,
    zh: country.ch,
    en: country.en,
    index: String(index).padStart(2, "0"),
    subName: proxy._subName ?? "",
    name: proxy.name ?? "",
  };

  return format.replace(/\{(\w+)\}/g, (token, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : token
  );
}

function operator(proxies) {
  const groups = new Map();

  for (const proxy of nameClear(proxies)) {
    const code = getCountryCodeFromName(proxy.name);
    if (!groups.has(code)) groups.set(code, []);
    const group = groups.get(code);
    group.push({
      ...proxy,
      name: formatName(proxy, byAbbr[code], group.length + 1),
    });
  }

  return Array.from(groups.values()).flat();
}
