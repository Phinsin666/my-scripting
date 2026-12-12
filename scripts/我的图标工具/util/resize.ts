class Resize {
  private KEY = "my_icon_tool_resize_setting";

  sizes: number[] = [120, 144, 256, 512];

  constructor() {
    this.readStorage();
  }

  readStorage() {
    const saved = Storage.get<{ sizes?: number[] }>(this.KEY);
    if (saved && Array.isArray(saved.sizes)) {
      this.sizes = saved.sizes;
    }
  }

  save() {
    Storage.set(this.KEY, { sizes: this.sizes });
  }
}

export const resize = new Resize();
