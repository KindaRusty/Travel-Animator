// Functions being tried out: they stay off until somebody switches them on in the settings of this device.
const KEY = 'studio.trying';
export const trying = {
  get on() {
    return localStorage.getItem(KEY) === '1';
  },
  set on(value) {
    localStorage.setItem(KEY, value ? '1' : '');
  },
};
