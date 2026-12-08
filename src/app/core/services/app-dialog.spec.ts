import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom, of } from 'rxjs';
import { NATIVE_DIALOG_PRESENTER } from '../native/native-dialog-presenter';
import { AppDialogService, type AppDialogRef } from './app-dialog';

class TestDialog {}

describe('AppDialogService', () => {
  it('keeps Material as the web dialog presenter', async () => {
    const materialRef = {
      id: 'web-dialog',
      componentInstance: {},
      afterClosed: () => of('closed'),
      close: vi.fn(),
    };
    const material = {
      open: vi.fn(() => materialRef),
      openDialogs: [],
      getDialogById: vi.fn(),
      closeAll: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [AppDialogService, { provide: MatDialog, useValue: material }],
    });

    const service = TestBed.inject(AppDialogService);
    const ref = service.open<TestDialog, void, string>(TestDialog);

    expect(await firstValueFrom(ref.afterClosed())).toBe('closed');
    expect(material.open).toHaveBeenCalledOnce();
  });

  it('routes native dialog opens through the Ionic presenter', () => {
    const nativeRef: AppDialogRef<TestDialog, string> = {
      id: 'native-dialog',
      componentInstance: null,
      afterClosed: () => of(undefined),
      close: vi.fn(),
    };
    const native = {
      open: vi.fn(() => nativeRef),
      openDialogs: [],
      getDialogById: vi.fn(),
      closeTopmost: vi.fn(() => false),
      closeDialogsOf: vi.fn(),
      closeAll: vi.fn(),
    };
    const material = { open: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        AppDialogService,
        { provide: MatDialog, useValue: material },
        { provide: NATIVE_DIALOG_PRESENTER, useValue: native },
      ],
    });

    const ref = TestBed.inject(AppDialogService).open<TestDialog, void, string>(TestDialog);

    expect(ref).toBe(nativeRef);
    expect(native.open).toHaveBeenCalledOnce();
    expect(material.open).not.toHaveBeenCalled();
  });
});
