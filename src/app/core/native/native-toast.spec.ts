import { TestBed } from '@angular/core/testing';
import { ToastController } from '@ionic/angular';
import { IonicToastPresenter } from './native-toast';

describe('IonicToastPresenter', () => {
  it('presents a themed toast and forwards an optional action', async () => {
    const present = vi.fn();
    const create = vi.fn(async () => ({ present }));
    const action = vi.fn();

    TestBed.configureTestingModule({
      providers: [IonicToastPresenter, { provide: ToastController, useValue: { create } }],
    });

    await TestBed.inject(IonicToastPresenter).show('Room saved', 3200, 'Undo', action);

    expect(create).toHaveBeenCalledWith({
      message: 'Room saved',
      duration: 3200,
      position: 'bottom',
      cssClass: 'sadafm-native-toast',
      buttons: [{ text: 'Undo', handler: action }],
    });
    expect(present).toHaveBeenCalledOnce();
  });
});
