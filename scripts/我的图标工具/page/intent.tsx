import {
  Button,
  Navigation,
  NavigationStack,
  ProgressView,
  useEffect,
  useObservable,
} from "scripting";
import { View as UploadView } from "./upload";
import { itunes } from "../util/itunes";

export function View({ appid, region }: { appid: string; region: string }) {
  const dismiss = Navigation.useDismiss();
  const res = useObservable<any>(null);

  async function init() {
    try {
      if (!appid) throw new Error("未从链接中识别到 App ID");
      const { results } = await itunes.lookup(appid, region);
      if (!Array.isArray(results) || results.length === 0) {
        throw new Error(`未在 ${region.toUpperCase()} 区找到 ID 为 ${appid} 的应用`);
      }
      const iconUrl = results[0].artworkUrl512 || results[0].artworkUrl100;
      const i = await UIImage.fromURL(iconUrl);
      if (!i) throw new Error("图标加载失败");
      res.setValue({ res: results[0], img: i, url: iconUrl });
    } catch (e) {
      await Dialog.alert({
        title: "错误",
        message: String(e),
      });
      dismiss();
    }
  }

  useEffect(() => {
    init();
  }, []);

  if (!res.value?.img) return <EmptyView />;

  return (
    <UploadView
      img={res.value.img}
      url={res.value.url}
      filename={res.value.res.trackName}
    />
  );
}

function EmptyView() {
  const dismiss = Navigation.useDismiss();
  return (
    <NavigationStack>
      <ProgressView
        toolbar={{
          topBarLeading: [<Button title="关闭" systemImage={"xmark"} action={dismiss} />],
        }}
      />
    </NavigationStack>
  );
}
