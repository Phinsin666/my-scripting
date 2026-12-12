import { fetch } from "scripting";

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/\s+/g, " ");
  return cleaned || "icon";
}

class GitHub {
  private KEY = "my_icon_tool_github_setting";

  TOKEN = "";
  OWNER = "";
  REPO = "";
  PATH = "";

  constructor() {
    const saved = Storage.get<Partial<GitHub>>(this.KEY);
    if (saved) {
      this.TOKEN = saved.TOKEN ?? "";
      this.OWNER = saved.OWNER ?? "";
      this.REPO = saved.REPO ?? "";
      this.PATH = saved.PATH ?? "";
    }
  }

  save() {
    Storage.set(this.KEY, {
      TOKEN: this.TOKEN.trim(),
      OWNER: this.OWNER.trim(),
      REPO: this.REPO.trim(),
      PATH: this.PATH.trim(),
    });
  }

  isConfigured(): boolean {
    return Boolean(this.TOKEN.trim() && this.OWNER.trim() && this.REPO.trim());
  }

  private buildContentsUrl(filename: string): string {
    const owner = encodeURIComponent(this.OWNER.trim());
    const repo = encodeURIComponent(this.REPO.trim());
    const segments = [
      ...this.PATH.trim()
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean),
      filename,
    ].map((seg) => encodeURIComponent(seg));

    return `https://api.github.com/repos/${owner}/${repo}/contents/${segments.join("/")}`;
  }

  private headers() {
    return {
      Authorization: `Bearer ${this.TOKEN.trim()}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    };
  }

  async upload(data: Data, filename: string): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("请先在右上角「设置」中填写 GitHub Token、所有者和仓库");
    }

    const url = this.buildContentsUrl(filename);

    // 尝试先获取现有文件 sha（若文件已存在则更新，避免 422）
    let sha: string | undefined;
    const infoRes = await fetch(url, { headers: this.headers() });
    if (infoRes.ok) {
      const infoJson = await infoRes.json();
      if (infoJson && typeof infoJson.sha === "string") {
        sha = infoJson.sha;
      }
    } else if (infoRes.status === 401 || infoRes.status === 403) {
      const errJson = await infoRes.json().catch(() => ({}));
      throw new Error(`GitHub 认证失败 (${infoRes.status}): ${errJson.message || "请检查 Token 及 Repo 权限"}`);
    }

    const body: Record<string, string> = {
      message: `upload: ${filename}`,
      content: data.toBase64String(),
    };
    if (sha) body.sha = sha;

    const putRes = await fetch(url, {
      method: "PUT",
      headers: this.headers(),
      body: JSON.stringify(body),
    });

    const putJson = await putRes.json().catch(() => ({}));
    if (!putRes.ok) {
      throw new Error(`GitHub 上传失败 (${putRes.status}): ${putJson.message || "未知错误"}`);
    }

    const downloadUrl = putJson?.content?.download_url;
    if (!downloadUrl) {
      throw new Error("上传完成但未获取到下载链接");
    }
    return downloadUrl;
  }
}

export const github = new GitHub();
