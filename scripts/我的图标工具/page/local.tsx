import { Button, List, Section, useObservable } from "scripting";
import { View as UploadView } from "./upload";

export function View() {
  return (
    <List>
      <Section title={"文件"}>
        <FileButton />
      </Section>
      <Section title={"图片"}>
        <PhotoButton />
        <CameraButton />
      </Section>
    </List>
  );
}

function PhotoButton() {
  const isPresented = useObservable(false);
  const imgData = useObservable<UIImage | null>(null);
  return (
    <Button
      title="相册"
      systemImage="photo"
      action={async () => {
        try {
          const [img] = await Photos.pickPhotos(1);
          if (!img) return;
          imgData.setValue(img);
          isPresented.setValue(true);
        } catch (e) {
          await Dialog.alert({ title: "错误", message: String(e) });
        }
      }}
      sheet={
        imgData.value
          ? {
              isPresented: isPresented,
              content: (
                <UploadView img={imgData.value} presentationDetents={["medium", "large"]} />
              ),
            }
          : undefined
      }
    />
  );
}

function CameraButton() {
  const isPresented = useObservable(false);
  const imgData = useObservable<UIImage | null>(null);
  return (
    <Button
      title="相机"
      systemImage="camera"
      action={async () => {
        try {
          const img = await Photos.takePhoto();
          if (!img) return;
          imgData.setValue(img);
          isPresented.setValue(true);
        } catch (e) {
          await Dialog.alert({ title: "错误", message: String(e) });
        }
      }}
      sheet={
        imgData.value
          ? {
              isPresented: isPresented,
              content: (
                <UploadView img={imgData.value} presentationDetents={["medium", "large"]} />
              ),
            }
          : undefined
      }
    />
  );
}

function FileButton() {
  const isPresented = useObservable(false);
  const imgData = useObservable<UIImage | null>(null);
  const fileName = useObservable<string | undefined>(undefined);
  return (
    <Button
      title="文件"
      systemImage="folder"
      action={async () => {
        try {
          const [path] = await DocumentPicker.pickFiles({
            types: [
              "public.image",
              "public.jpeg",
              "public.png",
              "public.heic",
              "public.heif",
              "public.tiff",
              "com.compuserve.gif",
              "public.svg-image",
              "com.microsoft.bmp",
              "com.microsoft.ico",
            ],
          });
          if (!path) return;

          const file = await FileManager.readAsData(path);
          const img = UIImage.fromData(file);
          if (!img) {
            await Dialog.alert({ title: "错误", message: "无法解析该图片文件" });
            return;
          }

          const base = path.split("/").pop()?.replace(/\.[^.]+$/, "");
          fileName.setValue(base);
          imgData.setValue(img);
          isPresented.setValue(true);
        } catch (e) {
          await Dialog.alert({ title: "错误", message: String(e) });
        }
      }}
      sheet={
        imgData.value
          ? {
              isPresented: isPresented,
              content: (
                <UploadView
                  img={imgData.value}
                  filename={fileName.value}
                  presentationDetents={["medium", "large"]}
                />
              ),
            }
          : undefined
      }
    />
  );
}
