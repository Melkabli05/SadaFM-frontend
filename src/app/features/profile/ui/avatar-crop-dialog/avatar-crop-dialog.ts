import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSliderModule } from '@angular/material/slider';
import { DialogHeader } from '../../../../shared/ui/dialog-header/dialog-header';
import {
  PROFILE_AVATAR_EXPORT_PX,
  PROFILE_AVATAR_MAX_DECODE_PX,
  PROFILE_AVATAR_MIN_PX,
  PROFILE_AVATAR_TARGET_MAX_BYTES,
} from '../../constants/profile.constants';

export interface AvatarCropDialogData {
  readonly file: File;
}

export interface AvatarCropDialogResult {
  readonly blob: Blob;
  readonly previewUrl: string;
}

const PREVIEW_CANVAS_PX = 256;
const FALLBACK_EXPORT_PX = 256;
const JPEG_QUALITIES: readonly number[] = [0.88, 0.78, 0.65, 0.5];

@Component({
  selector: 'app-avatar-crop-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatSliderModule, DialogHeader],
  templateUrl: './avatar-crop-dialog.html',
  styleUrl: './avatar-crop-dialog.scss',
})
export class AvatarCropDialog {
  private readonly dialogRef = inject(
    MatDialogRef<AvatarCropDialog, AvatarCropDialogResult | undefined>,
  );
  private readonly data = inject<AvatarCropDialogData>(MAT_DIALOG_DATA);
  private readonly destroyRef = inject(DestroyRef);
  private readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('cropCanvas');

  readonly zoom = signal(1);
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private sourceImage: HTMLImageElement | null = null;
  private sourceUrl: string | null = null;
  private offsetX = 0;
  private offsetY = 0;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginX = 0;
  private dragOriginY = 0;

  readonly canApply = computed(
    () => !this.loading() && !this.exporting() && this.errorMessage() === null,
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      if (this.sourceUrl) {
        URL.revokeObjectURL(this.sourceUrl);
        this.sourceUrl = null;
      }
    });
    this.loadImage(this.data.file);
  }

  onZoomChange(next: number): void {
    const clamped = Math.min(3, Math.max(1, Number.isFinite(next) ? next : 1));
    this.zoom.set(clamped);
    this.clampOffsets();
    this.redraw();
  }

  nudgeZoom(delta: number): void {
    this.onZoomChange(Number((this.zoom() + delta).toFixed(2)));
  }

  /** Arrow keys nudge the crop; Shift nudges further, Home recenters. */
  onStageKeydown(event: KeyboardEvent): void {
    if (!this.sourceImage) return;
    const step = event.shiftKey ? 24 : 6;
    const rtl = (event.currentTarget as HTMLElement).closest('[dir="rtl"]') !== null;
    switch (event.key) {
      case 'ArrowLeft':
        this.offsetX += rtl ? step : -step;
        break;
      case 'ArrowRight':
        this.offsetX += rtl ? -step : step;
        break;
      case 'ArrowUp':
        this.offsetY -= step;
        break;
      case 'ArrowDown':
        this.offsetY += step;
        break;
      case 'Home':
        this.offsetX = 0;
        this.offsetY = 0;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.clampOffsets();
    this.redraw();
  }

  onPointerDown(event: PointerEvent): void {
    if (!this.sourceImage) return;
    this.dragPointerId = event.pointerId;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragOriginX = this.offsetX;
    this.dragOriginY = this.offsetY;
    const target = event.currentTarget;
    if (target instanceof HTMLElement && typeof target.setPointerCapture === 'function') {
      target.setPointerCapture(event.pointerId);
    }
  }

  onPointerMove(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId || !this.sourceImage) return;
    const bounds = this.canvasRef()?.nativeElement.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;

    this.offsetX =
      this.dragOriginX + ((event.clientX - this.dragStartX) * PREVIEW_CANVAS_PX) / bounds.width;
    this.offsetY =
      this.dragOriginY + ((event.clientY - this.dragStartY) * PREVIEW_CANVAS_PX) / bounds.height;
    this.clampOffsets();
    this.redraw();
  }

  onPointerUp(event: PointerEvent): void {
    if (this.dragPointerId === event.pointerId) {
      this.dragPointerId = null;
    }
  }

  cancel(): void {
    this.dialogRef.close(undefined);
  }

  async applyCrop(): Promise<void> {
    if (!this.canApply() || !this.sourceImage) return;
    this.exporting.set(true);
    try {
      let bestBlob = await this.encodeSquareJpeg(PROFILE_AVATAR_EXPORT_PX);
      if (!bestBlob || bestBlob.size > PROFILE_AVATAR_TARGET_MAX_BYTES) {
        const compactBlob = await this.encodeSquareJpeg(FALLBACK_EXPORT_PX);
        if (compactBlob && (!bestBlob || compactBlob.size < bestBlob.size)) {
          bestBlob = compactBlob;
        }
      }

      if (!bestBlob) {
        this.errorMessage.set("Couldn't save the cropped photo.");
        return;
      }

      const previewUrl = URL.createObjectURL(bestBlob);
      this.dialogRef.close({ blob: bestBlob, previewUrl });
    } finally {
      this.exporting.set(false);
    }
  }

  private loadImage(file: File): void {
    this.sourceUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      if (Math.min(width, height) < PROFILE_AVATAR_MIN_PX) {
        this.errorMessage.set(
          `Photo must be at least ${PROFILE_AVATAR_MIN_PX}×${PROFILE_AVATAR_MIN_PX} px.`,
        );
        this.loading.set(false);
        return;
      }
      if (Math.max(width, height) > PROFILE_AVATAR_MAX_DECODE_PX) {
        this.errorMessage.set(
          `Photo can't be larger than ${PROFILE_AVATAR_MAX_DECODE_PX}×${PROFILE_AVATAR_MAX_DECODE_PX} px.`,
        );
        this.loading.set(false);
        return;
      }
      this.sourceImage = img;
      this.offsetX = 0;
      this.offsetY = 0;
      this.loading.set(false);
      queueMicrotask(() => this.redraw());
    };
    img.onerror = () => {
      this.errorMessage.set("Couldn't open that as a JPEG or PNG.");
      this.loading.set(false);
    };
    img.src = this.sourceUrl;
  }

  private clampOffsets(): void {
    const img = this.sourceImage;
    if (!img) return;
    const baseScale = PREVIEW_CANVAS_PX / Math.min(img.naturalWidth, img.naturalHeight);
    const drawW = img.naturalWidth * baseScale * this.zoom();
    const drawH = img.naturalHeight * baseScale * this.zoom();
    const maxOffsetX = Math.max(0, (drawW - PREVIEW_CANVAS_PX) / 2);
    const maxOffsetY = Math.max(0, (drawH - PREVIEW_CANVAS_PX) / 2);
    this.offsetX = Math.min(maxOffsetX, Math.max(-maxOffsetX, this.offsetX));
    this.offsetY = Math.min(maxOffsetY, Math.max(-maxOffsetY, this.offsetY));
  }

  private redraw(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.sourceImage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.drawToContext(ctx, PREVIEW_CANVAS_PX);
  }

  private drawToContext(ctx: CanvasRenderingContext2D, targetPx: number): void {
    const img = this.sourceImage;
    if (!img) return;
    const ratio = targetPx / PREVIEW_CANVAS_PX;
    const baseScale = targetPx / Math.min(img.naturalWidth, img.naturalHeight);
    const drawW = img.naturalWidth * baseScale * this.zoom();
    const drawH = img.naturalHeight * baseScale * this.zoom();
    const dx = (targetPx - drawW) / 2 + this.offsetX * ratio;
    const dy = (targetPx - drawH) / 2 + this.offsetY * ratio;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetPx, targetPx);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }

  private async encodeSquareJpeg(sidePx: number): Promise<Blob | null> {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = sidePx;
    exportCanvas.height = sidePx;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) {
      this.errorMessage.set("Couldn't prepare preview.");
      return null;
    }
    this.drawToContext(ctx, sidePx);

    let bestBlob: Blob | null = null;
    for (const quality of JPEG_QUALITIES) {
      const blob = await new Promise<Blob | null>((resolve) =>
        exportCanvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (!blob) continue;
      bestBlob = blob;
      if (blob.size <= PROFILE_AVATAR_TARGET_MAX_BYTES) break;
    }
    return bestBlob;
  }
}
