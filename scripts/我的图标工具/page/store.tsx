import {
  ContentUnavailableView,
  HStack,
  Image,
  List,
  ProgressView,
  Rectangle,
  Section,
  Text,
  useEffect,
  useObservable,
  VStack,
} from "scripting";
import { itunes } from "../util/itunes";
import { View as UploadView } from "./upload";

export function View() {
  const query = useObservable<string>("");
  const res = useObservable<any[] | null | undefined>(undefined);
  const errorMsg = useObservable<string | null>(null);
  const presented = useObservable(true);

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      const term = query.value.trim();
      if (!term) {
        res.setValue(undefined);
        errorMsg.setValue(null);
        return;
      }

      res.setValue(null); // 加载动画
      errorMsg.setValue(null);

      try {
        const enabledCountries = itunes.countries.filter((i) => i.enabled);
        const regions =
          enabledCountries.length > 0 ? enabledCountries : [{ region: "CN", enabled: true }];

        const settled = await Promise.allSettled(
          regions.map((i) => itunes.search(term, i.region, 8))
        );
        if (cancelled) return;

        const all: any[] = [];
        let firstError: string | null = null;
        for (const item of settled) {
          if (item.status === "fulfilled" && Array.isArray(item.value?.results)) {
            all.push(...item.value.results);
          } else if (item.status === "rejected" && !firstError) {
            firstError = String(item.reason);
          }
        }

        if (all.length === 0 && firstError) {
          errorMsg.setValue(firstError);
          res.setValue([]);
          return;
        }

        const m = new Map<number, any>();
        for (const i of all) {
          if (i?.trackId && !m.has(i.trackId)) {
            m.set(i.trackId, i);
          }
        }
        res.setValue([...m.values()]);
      } catch (e) {
        if (cancelled) return;
        errorMsg.setValue(String(e));
        res.setValue([]);
      }
    }, 600);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query.value]);

  return (
    <VStack searchable={{ value: query, presented: presented }}>
      {res.value === undefined ? (
        <ContentUnavailableView
          title="搜索 App Store 图标"
          systemImage="magnifyingglass"
          description="输入应用名称即可搜索并下载高清图标"
        />
      ) : res.value === null ? (
        <ProgressView />
      ) : errorMsg.value ? (
        <ContentUnavailableView
          title="搜索失败"
          systemImage="exclamationmark.triangle"
          description={errorMsg.value}
        />
      ) : res.value.length === 0 ? (
        <ContentUnavailableView title="暂无搜索结果" systemImage="magnifyingglass" />
      ) : (
        <List>
          <Section title={"搜索结果"}>
            {res.value.map((i: any) => (
              <AppView key={i.trackId} data={i} />
            ))}
          </Section>
        </List>
      )}
    </VStack>
  );
}

function AppView({ data }: { data: any }) {
  const isPresented = useObservable(false);
  const img = useObservable<UIImage | null>(null);
  const iconUrl: string = data.artworkUrl512 || data.artworkUrl100 || "";

  useEffect(() => {
    if (!iconUrl) return;
    let cancelled = false;
    UIImage.fromURL(iconUrl)
      .then((i) => {
        if (!cancelled && i) {
          img.setValue(i);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [iconUrl]);

  return (
    <HStack
      contentShape={"rect"}
      onTapGesture={async () => {
        if (!img.value && iconUrl) {
          try {
            const loaded = await UIImage.fromURL(iconUrl);
            if (loaded) img.setValue(loaded);
          } catch (e) {
            await Dialog.alert({ title: "图标加载失败", message: String(e) });
            return;
          }
        }
        if (img.value) {
          isPresented.setValue(true);
        } else {
          await Dialog.alert({ title: "提示", message: "图标加载中或无法获取，请稍后重试" });
        }
      }}
      sheet={
        img.value
          ? {
              isPresented: isPresented,
              content: (
                <UploadView
                  img={img.value}
                  url={iconUrl}
                  filename={data.trackName}
                  presentationDetents={["medium", "large"]}
                />
              ),
            }
          : undefined
      }>
      <Rectangle
        frame={{ height: 44, width: 44 }}
        hidden={true}
        overlay={
          <>
            {img.value ? (
              <Image
                image={img.value}
                resizable={true}
                frame={{ height: 44, width: 44 }}
                clipShape={{
                  type: "rect",
                  cornerRadius: 10,
                }}
              />
            ) : (
              <ProgressView />
            )}
          </>
        }
      />
      <VStack alignment={"leading"} lineLimit={1}>
        <Text font={"headline"}>{data.trackName}</Text>
        <Text font={"subheadline"} foregroundStyle={"secondaryLabel"}>
          {data.artistName}
        </Text>
      </VStack>
    </HStack>
  );
}
