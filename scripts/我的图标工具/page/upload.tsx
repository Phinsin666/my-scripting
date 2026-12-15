import {
  Button,
  ControlGroup,
  Group,
  Image,
  List,
  Navigation,
  NavigationStack,
  Picker,
  ProgressView,
  Section,
  Text,
  VStack,
  createContext,
  useContext,
  useEffect,
  useObservable,
} from "scripting";
import { github, sanitizeFilename } from "../util/github";
import { resize } from "../util/resize";
import { HistoryLookupSheet } from "./history";

const ImgContext = createContext<Observable<UIImage | undefined>>();

function ImgProvider({ children }: { children: JSX.Element }) {
  const img = useObservable<UIImage | undefined>(undefined);
  return <ImgContext.Provider value={img}>{children}</ImgContext.Provider>;
}

const SettingContext = createContext<Observable<{ shape: number; size: number }>>();

function SettingProvider({ children }: { children: JSX.Element }) {
  const setting = useObservable({ shape: 0, size: 0 });
  return <SettingContext.Provider value={setting}>{children}</SettingContext.Provider>;
}

async function saveToPhotos(image: UIImage | undefined, filename?: string) {
  try {
    if (!image) return await Dialog.alert({ title: "提示", message: "图片加载失败" });
    const data = image.toPNGData();
    if (!data) return await Dialog.alert({ title: "错误", message: "转换为 PNG 失败" });

    const safeName = sanitizeFilename(filename || "icon") + ".png";
    const ok = await Photos.savePhoto(data, { fileName: safeName });
    if (ok) {
      await Dialog.alert({ title: "已保存到相册", message: safeName });
    } else {
      await Dialog.alert({
        title: "保存失败",
        message: "请检查系统设置中是否已允许 Scripting 访问「照片」权限",
      });
    }
  } catch (e) {
    await Dialog.alert({ title: "保存出错", message: String(e) });
  }
}

async function exportToFiles(image: UIImage | undefined, filename?: string) {
  try {
    if (!image) return await Dialog.alert({ title: "提示", message: "图片加载失败" });
    const input = await Dialog.prompt({
      title: "导出 PNG 文件",
      message: "请输入文件名（无需扩展名）",
      defaultValue: sanitizeFilename(filename || "icon"),
    });
    if (!input) return;

    const data = image.toPNGData();
    if (!data) return await Dialog.alert({ title: "错误", message: "转换为 PNG 失败" });

    const finalName = sanitizeFilename(input) + ".png";
    const exported = await DocumentPicker.exportFiles({
      files: [{ data, name: finalName }],
    });
    if (exported && exported.length > 0) {
      await Dialog.alert({ title: "导出成功", message: finalName });
    }
  } catch (e) {
    await Dialog.alert({ title: "导出出错", message: String(e) });
  }
}

export function View({
  img,
  url,
  filename,
  allowHistoryLookup = true,
}: {
  img: UIImage;
  url?: string;
  filename?: string;
  allowHistoryLookup?: boolean;
}) {
  const dismiss = Navigation.useDismiss();
  return (
    <NavigationStack>
      <ImgProvider>
        <StackView
          img={img}
          url={url}
          filename={filename}
          allowHistoryLookup={allowHistoryLookup}
          navigationTitle={filename || "图标预览"}
          navigationBarTitleDisplayMode={"inline"}
          toolbar={{
            topBarLeading: [<Button title="关闭" systemImage={"xmark"} action={dismiss} />],
            topBarTrailing: [
              <DownloadToolbarButton filename={filename} />,
              <UploadButton filename={filename} />,
            ],
          }}
        />
      </ImgProvider>
    </NavigationStack>
  );
}

function StackView({
  img,
  url,
  filename,
  allowHistoryLookup,
}: {
  img: UIImage;
  url?: string;
  filename?: string;
  allowHistoryLookup?: boolean;
}) {
  return (
    <VStack>
      <SettingProvider>
        <>
          <PreviewSec img={img} url={url} filename={filename} />
          <List>
            <Section title={"图片处理"}>
              <ClipSec />
              <ResizeSec />
            </Section>
            <ActionSec
              url={url}
              filename={filename}
              allowHistoryLookup={allowHistoryLookup}
            />
          </List>
        </>
      </SettingProvider>
    </VStack>
  );
}

function PreviewSec({ img, url, filename }: { img: UIImage; url?: string; filename?: string }) {
  const image = useContext(ImgContext);
  const set = useContext(SettingContext);

  useEffect(() => {
    try {
      let newImg: UIImage = img;

      if (set.value.size !== 0) {
        const r = newImg.preparingThumbnail({
          height: set.value.size,
          width: set.value.size,
        });
        if (!r) throw new Error("缩放失败");
        newImg = r;
      }

      if (set.value.shape === 1) {
        const c = newImg.renderedInCircle();
        if (!c) throw new Error("圆形裁切失败");
        newImg = c;
      }

      image.setValue(newImg);
    } catch (e) {
      Dialog.alert({ title: "处理失败", message: String(e) });
    }
  }, [set.value]);

  if (!image.value) return <ProgressView />;
  const currentImg = image.value;

  return (
    <Image
      image={currentImg}
      clipShape={
        set.value.shape === 1
          ? { type: "rect", cornerRadius: 90 }
          : { type: "rect", cornerRadius: 41 }
      }
      resizable={true}
      frame={{ height: 180, width: 180 }}
      padding={{ top: 12, bottom: 4 }}
      contextMenu={{
        menuItems: (
          <Group>
            <ControlGroup>
              <Button
                title={"导出文件"}
                systemImage={"arrow.down.doc"}
                action={() => exportToFiles(image.value, filename)}
              />
              <Button
                title={"保存相册"}
                systemImage={"photo"}
                action={() => saveToPhotos(image.value, filename)}
              />
              <Button
                title={"拷贝"}
                systemImage={"doc.on.doc"}
                action={() => {
                  if (image.value) Pasteboard.setImage(image.value);
                }}
              />
              <Button
                title={"共享"}
                systemImage={"square.and.arrow.up"}
                action={() => {
                  if (image.value) ShareSheet.present([image.value]);
                }}
              />
            </ControlGroup>
            {url ? (
              <Section>
                <Button
                  title={"拷贝原图链接"}
                  systemImage={"link"}
                  action={() => Pasteboard.setString(url)}
                />
              </Section>
            ) : null}
          </Group>
        ),
      }}
    />
  );
}

function ActionSec({
  url,
  filename,
  allowHistoryLookup = true,
}: {
  url?: string;
  filename?: string;
  allowHistoryLookup?: boolean;
}) {
  const image = useContext(ImgContext);
  const uploading = useObservable(false);
  const showHistory = useObservable(false);

  return (
    <>
      {allowHistoryLookup && filename ? (
        <Section title={"旧版图标"}>
          <Button
            title={"查找历史版本图标（去牛皮癣）"}
            systemImage={"clock.arrow.circlepath"}
            action={() => showHistory.setValue(true)}
            sheet={{
              isPresented: showHistory,
              content: (
                <HistoryLookupSheet
                  initialName={filename}
                  presentationDetents={["large"]}
                />
              ),
            }}
          />
        </Section>
      ) : null}
      <Section title={"下载与分享"}>
      <Button
        title={"导出 PNG 到文件"}
        systemImage={"arrow.down.circle"}
        action={() => exportToFiles(image.value, filename)}
      />
      <Button
        title={"保存到相册"}
        systemImage={"photo.badge.arrow.down"}
        action={() => saveToPhotos(image.value, filename)}
      />
      <Button
        title={"拷贝图片"}
        systemImage={"doc.on.doc"}
        action={async () => {
          if (!image.value) return;
          Pasteboard.setImage(image.value);
          await Dialog.alert({ title: "已拷贝", message: "图标已复制到剪贴板" });
        }}
      />
      <Button
        title={"系统共享"}
        systemImage={"square.and.arrow.up"}
        action={() => {
          if (image.value) ShareSheet.present([image.value]);
        }}
      />
      {url ? (
        <Button
          title={"拷贝原图链接"}
          systemImage={"link"}
          action={async () => {
            Pasteboard.setString(url);
            await Dialog.alert({ title: "已拷贝链接", message: url });
          }}
        />
      ) : null}
      <Button
        title={uploading.value ? "正在上传到 GitHub..." : "上传到 GitHub"}
        systemImage={"icloud.and.arrow.up"}
        disabled={uploading.value}
        action={async () => {
          await handleGitHubUpload(image.value, filename, uploading);
        }}
      />
      </Section>
    </>
  );
}

function ClipSec() {
  const set = useContext(SettingContext);
  const v = useObservable(0);
  useEffect(() => {
    set.setValue({ shape: v.value, size: set.value.size });
  }, [v.value]);
  return (
    <Picker title="裁切图标" value={v}>
      <Text tag={0}>{"默认"}</Text>
      <Text tag={1}>{"圆形"}</Text>
    </Picker>
  );
}

function ResizeSec() {
  const set = useContext(SettingContext);
  const v = useObservable(0);

  useEffect(() => {
    set.setValue({ shape: set.value.shape, size: v.value });
  }, [v.value]);

  return (
    <Picker title="缩放图标" value={v}>
      <Text tag={0}>{"原始尺寸"}</Text>
      {resize.sizes.map((s) => (
        <Text key={s} tag={s}>{`${s} × ${s}`}</Text>
      ))}
    </Picker>
  );
}

function DownloadToolbarButton({ filename }: { filename?: string }) {
  const image = useContext(ImgContext);
  return (
    <Button
      title={"导出"}
      systemImage={"arrow.down.circle"}
      action={() => exportToFiles(image.value, filename)}
    />
  );
}

async function handleGitHubUpload(
  currentImg: UIImage | undefined,
  filename: string | undefined,
  load: Observable<boolean>,
  onDone?: () => void
) {
  try {
    if (!currentImg) {
      await Dialog.alert({ title: "提示", message: "图片加载失败" });
      return;
    }
    if (!github.isConfigured()) {
      await Dialog.alert({
        title: "未配置 GitHub",
        message: "若要上传到 GitHub，请先在首页右上角「设置」中填写 Token、所有者和仓库；本地保存请直接点击「导出 PNG 到文件」或「保存到相册」。",
      });
      return;
    }

    const name = await Dialog.prompt({
      title: "上传到 GitHub",
      message: "请输入文件名（无需扩展名）",
      defaultValue: sanitizeFilename(filename || "icon"),
    });
    if (!name) return;

    load.setValue(true);
    const png = currentImg.toPNGData();
    if (!png) throw new Error("转为 PNG 失败");
    const downloadUrl = await github.upload(png, sanitizeFilename(name) + ".png");

    const i = await Dialog.actionSheet({
      title: "上传成功",
      message: downloadUrl,
      actions: [{ label: "拷贝链接" }],
    });
    if (i === 0) {
      Pasteboard.setString(downloadUrl);
    }
    if (onDone) onDone();
  } catch (e) {
    await Dialog.alert({
      title: "上传错误",
      message: String(e),
    });
  } finally {
    load.setValue(false);
  }
}

function UploadButton({ filename }: { filename?: string }) {
  const dismiss = Navigation.useDismiss();
  const load = useObservable(false);
  const image = useContext(ImgContext);

  return (
    <Button
      action={async () => {
        await handleGitHubUpload(image.value, filename, load, dismiss);
      }}>
      {load.value ? <ProgressView /> : <Image systemName={"icloud.and.arrow.up"} />}
    </Button>
  );
}
