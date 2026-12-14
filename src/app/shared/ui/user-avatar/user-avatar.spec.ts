import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { UserAvatar, type UserAvatarSize } from "./user-avatar";

@Component({
  imports: [UserAvatar],
  template: `<app-user-avatar
    [src]="url()"
    [name]="name()"
    [seed]="seed()"
    [size]="size()"
    [alt]="alt()"
    [initialCount]="initialCount()"
  />`,
})
class Host {
  readonly url = signal<string | null>(null);
  readonly name = signal("Marisel V");
  readonly seed = signal("");
  readonly size = signal<UserAvatarSize | null>(null);
  readonly alt = signal("");
  readonly initialCount = signal<1 | 2>(1);
}

describe("UserAvatar", () => {
  it("renders first initial from name when no photo", async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent.trim()).toBe("M");
  });

  it("renders two initials when initialCount is 2", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.initialCount.set(2);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe("MV");
  });

  it("derives Arabic initials without uppercasing damage", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name.set("محمد الكبلي");
    fixture.componentInstance.initialCount.set(2);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe("ما");
  });

  it("skips leading emoji and punctuation for the initial", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.name.set("🇲🇦 Mohamed");
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe("M");
  });

  it("renders photo and falls back to initial on error", async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url.set("https://example.com/a.png");
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector("img") as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.alt).toBe("");
    img.dispatchEvent(new Event("error"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("img")).toBeNull();
    expect(fixture.nativeElement.textContent.trim()).toBe("M");
  });

  it("retries when src changes after an error", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url.set("https://example.com/a.png");
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector("img")
      .dispatchEvent(new Event("error"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("img")).toBeNull();
    fixture.componentInstance.url.set("https://example.com/b.png");
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector("img") as HTMLImageElement;
    expect(img?.src).toContain("b.png");
  });

  it("applies a deterministic chip class from seed", async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    fixture.componentInstance.seed.set("user-1");
    fixture.detectChanges();
    const face = fixture.nativeElement.querySelector(
      ".user-avatar-face",
    ) as HTMLElement;
    expect(face.className).toMatch(/avatar-chip-/);
  });

  it("generates the same local avatar when a seed is reused", async () => {
    const fixture = TestBed.createComponent(Host);
    const render = async (seed: string) => {
      fixture.componentInstance.seed.set(seed);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement.querySelector("img")?.getAttribute("src") as
        string | undefined;
    };

    const first = await render("user-1");
    const second = await render("user-2");
    expect(first).toMatch(/^data:image\/svg\+xml/);
    expect(second).toMatch(/^data:image\/svg\+xml/);
    expect(first === second).toBe(false);
    expect((await render("user-1")) === first).toBe(true);
  });

  it("keeps photos first and uses a generated avatar if the photo fails", async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url.set("/avatars/avatar-03.svg");
    fixture.componentInstance.seed.set("user-1");
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/avatars/avatar-03.svg");
    img.dispatchEvent(new Event("error"));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const fallback = fixture.nativeElement.querySelector(
      "img",
    ) as HTMLImageElement;
    expect(fallback.getAttribute("src")).toMatch(/^data:image\/svg\+xml/);
    fallback.dispatchEvent(new Event("error"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("img")).toBeNull();
    expect(fixture.nativeElement.textContent.trim()).toBe("M");
  });

  it("applies size class and intrinsic dimensions", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.size.set("lg");
    fixture.componentInstance.url.set("https://example.com/a.png");
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector(
      "app-user-avatar",
    ) as HTMLElement;
    expect(host.classList.contains("avatar-size-lg")).toBe(true);
    const img = fixture.nativeElement.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("width")).toBe("48");
    expect(img.getAttribute("height")).toBe("48");
  });

  it("exposes alt text only when provided", () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.url.set("https://example.com/a.png");
    fixture.componentInstance.alt.set("Marisel profile photo");
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector("img") as HTMLImageElement;
    expect(img.alt).toBe("Marisel profile photo");
    const face = fixture.nativeElement.querySelector(
      ".user-avatar-face",
    ) as HTMLElement;
    expect(face.getAttribute("aria-hidden")).toBeNull();
  });
});
