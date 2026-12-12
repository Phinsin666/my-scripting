import { Navigation, Script, Intent } from "scripting";
import { View } from "./page/intent";

(async () => {
  if (!Intent.urlsParameter || Intent.urlsParameter.length === 0) return;
  const raw = Array.isArray(Intent.urlsParameter)
    ? Intent.urlsParameter[0]
    : String(Intent.urlsParameter);
  const url = String(raw || "");

  // 从 App Store URL 中提取应用 ID 和地区
  // 例: https://apps.apple.com/cn/app/wechat/id414478124
  const idMatch = url.match(/\/id(\d+)/i);
  const appid = idMatch ? idMatch[1] : "";

  const regionMatch = url.match(/apps\.apple\.com\/([a-z]{2})\//i);
  const region = regionMatch ? regionMatch[1].toLowerCase() : "cn";

  await Navigation.present({
    element: <View appid={appid} region={region} />,
  });
})().finally(Script.exit);
