import {
  Button,
  ContentUnavailableView,
  HStack,
  Image,
  List,
  Navigation,
  NavigationLink,
  NavigationStack,
  Picker,
  ProgressView,
  Rectangle,
  Section,
  Spacer,
  Text,
  VStack,
  useEffect,
  useObservable,
} from "scripting";
import {
  extractCleanAppName,
  historyService,
  type HistoryAppItem,
  type HistoryIconItem,
} from "../util/history";
import { View as UploadView } from "./upload";

const PAGE_SIZE = 24;

/**
 * 独立入口：搜索应用以浏览其历史版本图标
 */
export function HistorySearchView() {
  const query = useObservable<string>("");
  const apps = useObservable<HistoryAppItem[] | null | undefined>(undefined);
  const errorMsg = useObservable<string | null>(null);
  const presented = useObservable(true);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const term = query.value.trim();
      if (!term) {
        apps.setValue(undefined);
        errorMsg.setValue(null);
        return;
      }

      apps.setValue(null);
      errorMsg.setValue(null);

      try {
        const list = await historyService.searchApps(term);
        if (cancelled) return;
        apps.setValue(list);
      } catch (e) {
        if (cancelled) return;
        errorMsg.setValue(String(e));
        apps.setValue([]);
      }
    }, 600);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query.value]);

  return (
    <VStack searchable={{ value: query, presented: presented }}>
      {apps.value === undefined ? (
        <ContentUnavailableView
          title="搜索历史版本图标"
          systemImage="clock.arrow.circlepath"
          description="输入应用名称（如大众点评、淘宝、美团），查看无「牛皮癣」的旧版图标"
        />
      ) : apps.value === null ? (
        <ProgressView />
      ) : errorMsg.value ? (
        <ContentUnavailableView
          title="搜索失败"
          systemImage="exclamationmark.triangle"
          description={errorMsg.value}
        />
      ) : apps.value.length === 0 ? (
        <ContentUnavailableView
          title="未找到相关应用"
          systemImage="magnifyingglass"
          description="请尝试更简短的应用主名称（不含副标题）"
        />
      ) : (
        <List>
          <Section title={"选择应用查看历史图标"}>
            {apps.value.map((app) => (
              <NavigationLink
                key={app.id}
                destination={
                  <HistoryVersionsView
                    appId={app.id}
                    appName={app.name}
                    navigationTitle={`${app.name} 历史图标`}
                    navigationBarTitleDisplayMode={"inline"}
                  />
                }>
                <HistoryAppRow app={app} />
              </NavigationLink>
            ))}
          </Section>
        </List>
      )}
    </VStack>
  );
}

/**
 * 弹窗入口：从 App Store 图标详情页一键查找当前应用的历史版本图标
 */
export function HistoryLookupSheet({ initialName }: { initialName: string }) {
  const dismiss = Navigation.useDismiss();
  const cleanName = extractCleanAppName(initialName);
  const query = useObservable<string>(cleanName);
  const apps = useObservable<HistoryAppItem[] | null>(null);
  const selectedApp = useObservable<HistoryAppItem | null>(null);
  const errorMsg = useObservable<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const term = query.value.trim();
      if (!term) {
        apps.setValue([]);
        selectedApp.setValue(null);
        return;
      }

      apps.setValue(null);
      errorMsg.setValue(null);

      try {
        const list = await historyService.searchApps(term);
        if (cancelled) return;
        apps.setValue(list);
        // 若精确匹配或仅搜到一个，自动选中该应用直接展示历史图标
        const exact = list.find((a) => a.name.toLowerCase() === term.toLowerCase());
        if (exact) {
          selectedApp.setValue(exact);
        } else if (list.length === 1) {
          selectedApp.setValue(list[0]);
        } else {
          selectedApp.setValue(null);
        }
      } catch (e) {
        if (cancelled) return;
        errorMsg.setValue(String(e));
        apps.setValue([]);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query.value]);

  return (
    <NavigationStack>
      <VStack
        navigationTitle={selectedApp.value ? `${selectedApp.value.name} 历史图标` : "查找历史图标"}
        navigationBarTitleDisplayMode={"inline"}
        searchable={{ value: query }}
        toolbar={{
          topBarLeading: [
            selectedApp.value && (apps.value?.length ?? 0) > 1 ? (
              <Button
                title={"重选应用"}
                systemImage={"chevron.left"}
                action={() => selectedApp.setValue(null)}
              />
            ) : (
              <Button title={"关闭"} systemImage={"xmark"} action={dismiss} />
            ),
          ],
          topBarTrailing:
            selectedApp.value && (apps.value?.length ?? 0) > 1
              ? [<Button title={"关闭"} systemImage={"xmark"} action={dismiss} />]
              : undefined,
        }}>
        {selectedApp.value ? (
          <HistoryVersionsView appId={selectedApp.value.id} appName={selectedApp.value.name} />
        ) : apps.value === null ? (
          <ProgressView />
        ) : errorMsg.value ? (
          <ContentUnavailableView
            title="搜索失败"
            systemImage="exclamationmark.triangle"
            description={errorMsg.value}
          />
        ) : apps.value.length === 0 ? (
          <ContentUnavailableView
            title="未找到历史版本"
            systemImage="clock.arrow.circlepath"
            description="可在顶部搜索框修改关键词重新搜索"
          />
        ) : (
          <List>
            <Section title={"请选择对应应用"}>
              {apps.value.map((app) => (
                <Button
                  key={app.id}
                  buttonStyle={"plain"}
                  action={() => selectedApp.setValue(app)}>
                  <HistoryAppRow app={app} />
                </Button>
              ))}
            </Section>
          </List>
        )}
      </VStack>
    </NavigationStack>
  );
}

/**
 * 某个应用的历史版本图标列表（支持按年份筛选 + 分页加载）
 */
export function HistoryVersionsView({ appId, appName }: { appId: string; appName: string }) {
  const icons = useObservable<HistoryIconItem[] | null>(null);
  const errorMsg = useObservable<string | null>(null);
  const selectedYear = useObservable<string>("全部");
  const visibleCount = useObservable<number>(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    icons.setValue(null);
    errorMsg.setValue(null);
    selectedYear.setValue("全部");
    visibleCount.setValue(PAGE_SIZE);

    historyService
      .getHistoryIcons(appId, appName)
      .then((list) => {
        if (!cancelled) icons.setValue(list);
      })
      .catch((e) => {
        if (!cancelled) {
          errorMsg.setValue(String(e));
          icons.setValue([]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [appId]);

  useEffect(() => {
    visibleCount.setValue(PAGE_SIZE);
  }, [selectedYear.value]);

  if (icons.value === null) {
    return <ProgressView />;
  }

  if (errorMsg.value) {
    return (
      <ContentUnavailableView
        title="加载历史图标失败"
        systemImage="exclamationmark.triangle"
        description={errorMsg.value}
      />
    );
  }

  if (icons.value.length === 0) {
    return (
      <ContentUnavailableView
        title="暂无历史版本图标"
        systemImage="clock.arrow.circlepath"
        description="该应用在历史库中暂未收录旧版本图标"
      />
    );
  }

  const years = ["全部", ...Array.from(new Set(icons.value.map((i) => i.year).filter(Boolean)))];
  const filtered =
    selectedYear.value === "全部"
      ? icons.value
      : icons.value.filter((i) => i.year === selectedYear.value);
  const visible = filtered.slice(0, visibleCount.value);
  const hasMore = visible.length < filtered.length;

  return (
    <List>
      <Section title={"筛选"}>
        <Picker title={"按年份筛选"} value={selectedYear}>
          {years.map((y) => (
            <Text key={y} tag={y}>
              {y === "全部" ? `全部（共 ${icons.value!.length} 个不同图标）` : `${y} 年`}
            </Text>
          ))}
        </Picker>
      </Section>
      <Section title={`历史图标（显示 ${visible.length} / ${filtered.length}）`}>
        {visible.map((item) => (
          <HistoryIconRow key={item.id} item={item} appName={appName} />
        ))}
        {hasMore ? (
          <Button
            title={`加载更多（剩余 ${filtered.length - visible.length} 个）`}
            systemImage={"arrow.down.circle"}
            action={() => visibleCount.setValue(visibleCount.value + PAGE_SIZE)}
          />
        ) : null}
      </Section>
    </List>
  );
}

function HistoryAppRow({ app }: { app: HistoryAppItem }) {
  const img = useObservable<UIImage | null>(null);

  useEffect(() => {
    let cancelled = false;
    UIImage.fromURL(app.iconUrl)
      .then((i) => {
        if (!cancelled && i) img.setValue(i);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [app.iconUrl]);

  return (
    <HStack contentShape={"rect"}>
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
                clipShape={{ type: "rect", cornerRadius: 10 }}
              />
            ) : (
              <ProgressView />
            )}
          </>
        }
      />
      <VStack alignment={"leading"} lineLimit={1}>
        <Text font={"headline"}>{app.name}</Text>
        <Text font={"subheadline"} foregroundStyle={"secondaryLabel"}>
          点击查看全部历史版本图标
        </Text>
      </VStack>
      <Spacer />
    </HStack>
  );
}

function HistoryIconRow({ item, appName }: { item: HistoryIconItem; appName: string }) {
  const isPresented = useObservable(false);
  const img = useObservable<UIImage | null>(null);

  useEffect(() => {
    let cancelled = false;
    UIImage.fromURL(item.iconUrl)
      .then((i) => {
        if (!cancelled && i) img.setValue(i);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [item.iconUrl]);

  const exportName = item.date ? `${appName}_${item.version}` : appName;

  return (
    <HStack
      contentShape={"rect"}
      onTapGesture={async () => {
        if (!img.value) {
          try {
            const loaded = await UIImage.fromURL(item.iconUrl);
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
                  url={item.iconUrl}
                  filename={exportName}
                  allowHistoryLookup={false}
                  presentationDetents={["medium", "large"]}
                />
              ),
            }
          : undefined
      }>
      <Rectangle
        frame={{ height: 52, width: 52 }}
        hidden={true}
        overlay={
          <>
            {img.value ? (
              <Image
                image={img.value}
                resizable={true}
                frame={{ height: 52, width: 52 }}
                clipShape={{ type: "rect", cornerRadius: 12 }}
              />
            ) : (
              <ProgressView />
            )}
          </>
        }
      />
      <VStack alignment={"leading"} lineLimit={1}>
        <Text font={"headline"}>{`版本 ${item.version}`}</Text>
        <Text font={"subheadline"} foregroundStyle={"secondaryLabel"}>
          {item.date || item.title}
        </Text>
      </VStack>
      <Spacer />
    </HStack>
  );
}
