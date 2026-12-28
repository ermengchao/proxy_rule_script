function operator(proxies) {
  const seen = new Set();
  const result = [];

  for (const item of proxies) {
    const parts = item.name.split(" "); 
    const flag = parts[0];     // 🇭🇰
    const code = parts[1];     // HK
    const countryKey = flag;

    if (!seen.has(countryKey)) {
      seen.add(countryKey);

      result.push({
        name: `${flag} ${code}`
      });
    }
  }

  return result;
}
