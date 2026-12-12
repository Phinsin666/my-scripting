import { fetch } from "scripting";

export interface CountryItem {
  region: string;
  enabled: boolean;
}

class ITunes {
  private KEY = "my_icon_tool_itunes_setting";
  private base = "https://itunes.apple.com";

  countries: CountryItem[] = [{ region: "CN", enabled: true }];

  constructor() {
    this.readStorage();
  }

  readStorage() {
    const saved = Storage.get<{ countries?: CountryItem[] }>(this.KEY);
    if (saved && Array.isArray(saved.countries) && saved.countries.length > 0) {
      this.countries = saved.countries;
    }
  }

  save() {
    Storage.set(this.KEY, { countries: this.countries });
  }

  async search(term: string, country = "cn", limit = 10, entity = "software") {
    const encodedTerm = encodeURIComponent(term.trim());
    const encodedCountry = encodeURIComponent(country.trim().toLowerCase() || "cn");
    const url = `${this.base}/search?term=${encodedTerm}&country=${encodedCountry}&entity=${entity}&limit=${limit}&explicit=yes`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`搜索请求失败 (${res.status})`);
    }
    return await res.json();
  }

  async lookup(appid: string, region = "cn") {
    const encodedId = encodeURIComponent(appid.trim());
    const encodedRegion = encodeURIComponent(region.trim().toLowerCase() || "cn");
    const url = `${this.base}/${encodedRegion}/lookup?id=${encodedId}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`查询应用失败 (${res.status})`);
    }
    return await res.json();
  }
}

export const itunes = new ITunes();
