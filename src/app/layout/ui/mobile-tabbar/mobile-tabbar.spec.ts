import { Component, provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { vi } from "vitest";
import { MobileTabbar } from "./mobile-tabbar";

@Component({ template: "" })
class TestPage {}

describe("MobileTabbar", () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MobileTabbar],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter(
          ["rooms", "people", "chats", "notifications", "profile"].map((path) => ({
            path,
            component: TestPage,
          })),
        ),
      ],
    }).compileComponents();
  });

  it("uses the four destination icons and keeps the Create action separate", async () => {
    const fixture = TestBed.createComponent(MobileTabbar);
    fixture.componentRef.setInput("unreadNotificationsCount", 3);
    const openCreate = vi.fn();
    fixture.componentInstance.startRoom.subscribe(openCreate);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(element.querySelectorAll(".mobile-tab"));
    expect(
      tabs.map((tab) =>
        tab.querySelector(".mobile-tab-label")?.textContent?.trim(),
      ),
    ).toEqual(["Rooms", "People", "Alerts", "Profile"]);
    expect(
      tabs.map((tab) => tab.querySelector("mat-icon")?.textContent?.trim()),
    ).toEqual([
      "graphic_eq",
      "people_outline",
      "notifications_none",
      "person_outline",
    ]);
    expect(
      tabs[2]?.querySelector(".mobile-tab-badge")?.textContent?.trim(),
    ).toBe("3");
    expect(tabs[2]?.querySelector(".sr-only")?.textContent).toContain(
      "3 unread",
    );
    expect(
      tabs[2]?.querySelector(".mobile-tab-badge")?.getAttribute("aria-hidden"),
    ).toBe("true");

    await TestBed.inject(Router).navigateByUrl("/people");
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
    expect(tabs[1]?.getAttribute("aria-current")).toBe("page");

    const fab = element.querySelector<HTMLButtonElement>(".mobile-golive-fab");
    expect(fab?.closest("nav")).toBeNull();
    // Material projects children into a zero-sized label when the button is icon-only.
    // Keep the decorative layer beside the button so it can cover the full wrapper.
    const ink = element.querySelector(".mobile-golive-ink");
    expect(ink?.parentElement).toBe(fab?.parentElement);
    expect(ink?.getAttribute("aria-hidden")).toBe("true");
    expect(fab?.getAttribute("aria-label")).toBe("Start a room");
    fab?.click();
    expect(openCreate).toHaveBeenCalledTimes(1);
    expect(fab?.getAttribute("aria-haspopup")).toBe("dialog");

    fixture.componentRef.setInput("startRoomOpening", true);
    fixture.detectChanges();
    expect(fab?.getAttribute("aria-busy")).toBe("true");
    expect(fab?.getAttribute("aria-label")).toBe("Opening room setup");
    fab?.click();
    expect(openCreate).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput("startRoomOpening", false);
    fixture.detectChanges();
    expect(fab?.getAttribute("aria-busy")).toBeNull();
  });

  it("shows Chats in the middle and exposes its unread label and current page", async () => {
    const fixture = TestBed.createComponent(MobileTabbar);
    fixture.componentRef.setInput("chatsAvailable", true);
    fixture.componentRef.setInput("chatsBadgeCount", 2);
    fixture.componentRef.setInput("chatsLabel", "Chats, 2 unread conversations");
    await TestBed.inject(Router).navigateByUrl("/chats");
    fixture.detectChanges();
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(element.querySelectorAll(".mobile-tab"));
    expect(tabs.map((tab) => tab.querySelector(".mobile-tab-label")?.textContent))
      .toEqual(["Rooms", "People", "Chats", "Alerts", "Profile"]);
    expect(tabs[2]?.getAttribute("aria-current")).toBe("page");
    expect(tabs[2]?.getAttribute("aria-label")).toBe("Chats, 2 unread conversations");
    expect(tabs[2]?.querySelector("app-count-badge")?.textContent?.trim()).toBe("2");
  });

  it("preserves the active-room creation guard and hides a zero unread count", () => {
    const fixture = TestBed.createComponent(MobileTabbar);
    fixture.componentRef.setInput("inRoom", true);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll(".mobile-tab")).toHaveLength(4);
    expect(element.querySelector(".mobile-golive-fab")).toBeNull();
    expect(element.querySelector(".mobile-golive-ink")).toBeNull();
    expect(element.querySelector(".mobile-tab-badge")).toBeNull();
  });
});
