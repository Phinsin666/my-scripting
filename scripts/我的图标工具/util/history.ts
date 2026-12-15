import { fetch } from "scripting";

export interface HistoryAppItem {
  id: string;
  name: string;
  iconUrl: string;
}

export interface HistoryIconItem {
  id: string;
  title: string;
  version: string;
  date: string;
  year: string;
  iconUrl: string;
}

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

/**
 * 清理 App Store 标题中的副标题，例如：
 * "大众点评 - 吃喝玩乐指南" -> "大众点评"
 * "美团-问美团，都安排" -> "美团"
 */
export function extractCleanAppName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "";
  const parts = trimmed.split(/\s*[-—–：:|·]\s*/);
  return (parts[0] || trimmed).trim();
}

function stripThumbnailSuffix(url: string): string {
  return url.replace(/_\d+x\d+(\.\w+)$/, "$1");
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

class HistoryIconService {
  async searchApps(keyword: string): Promise<HistoryAppItem[]> {
    const q = keyword.trim();
    if (!q) return [];

    const url = `https://www.wandoujia.com/search?key=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      throw new Error(`历史源搜索失败 (${res.status})`);
    }
    const html = await res.text();

    const results: HistoryAppItem[] = [];
    const seen = new Set<string>();

    const itemRegex = /<li[^>]*class="[^"]*search-item[^"]*"[^>]*>([\s\S]*?)<\/li>/g;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(html)) !== null) {
      const block = match[1];
      const idMatch = block.match(/https?:\/\/www\.wandoujia\.com\/apps\/(\d+)/);
      if (!idMatch) continue;
      const id = idMatch[1];
      if (seen.has(id)) continue;

      const nameMatch = block.match(/class="name"[^>]*>([\s\S]*?)<\/a>/);
      const rawName = nameMatch ? nameMatch[1].replace(/<[^>]+>/g, "").trim() : "";
      const name = decodeHtmlEntities(rawName);
      if (!name) continue;

      const imgMatch =
        block.match(/<img[^>]+data-original="(https?:\/\/[^"]+)"/) ||
        block.match(/<img[^>]+src="(https?:\/\/[^"]+)"/);
      const iconUrl = imgMatch ? stripThumbnailSuffix(imgMatch[1]) : "";
      if (!iconUrl) continue;

      seen.add(id);
      results.push({ id, name, iconUrl });
      if (results.length >= 15) break;
    }

    return results;
  }

  async getHistoryIcons(appId: string, fallbackName = ""): Promise<HistoryIconItem[]> {
    const url = `https://www.wandoujia.com/apps/${encodeURIComponent(appId)}/history`;
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      throw new Error(`获取历史版本失败 (${res.status})`);
    }
    const html = await res.text();

    const listMatch = html.match(/<ul[^>]*class="old-version-list"[^>]*>([\s\S]*?)<\/ul>/);
    if (!listMatch) return [];

    const listHtml = listMatch[1];
    const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/g;
    const seenUrls = new Set<string>();
    const items: HistoryIconItem[] = [];

    let match: RegExpExecArray | null;
    let idx = 0;
    while ((match = liRegex.exec(listHtml)) !== null) {
      const block = match[1];
      const imgMatch =
        block.match(/<img[^>]+data-original="(https?:\/\/[^"]+)"/) ||
        block.match(/<img[^>]+src="(https?:\/\/[^"]+)"/);
      if (!imgMatch) continue;

      const fullUrl = stripThumbnailSuffix(imgMatch[1]);
      if (seenUrls.has(fullUrl)) continue;
      seenUrls.add(fullUrl);

      const pMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/);
      const rawTitle = pMatch ? decodeHtmlEntities(pMatch[1].replace(/<[^>]+>/g, "").trim()) : fallbackName;

      const vnameMatch = block.match(/data-app-vname="([^"]+)"/);
      const isLatest = block.includes("latest-version-tag");
      const version = vnameMatch
        ? vnameMatch[1]
        : isLatest
          ? "最新版"
          : rawTitle.replace(fallbackName, "").trim() || `历史版 #${idx + 1}`;

      const dateMatch = fullUrl.match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
      const year = dateMatch ? dateMatch[1] : "未知";
      const date = dateMatch ? `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}` : "";

      items.push({
        id: `${appId}-${idx}`,
        title: rawTitle || fallbackName,
        version,
        date,
        year,
        iconUrl: fullUrl,
      });
      idx++;
    }

    return items;
  }
}

export const historyService = new HistoryIconService();
