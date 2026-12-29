export interface View {
  plain: boolean;
  even: boolean;
  muteLeft: boolean;
  muteRight: boolean;
}

const VIEW_KEY = 'gradus-view';
const FULL: View = {
  plain: false,
  even: false,
  muteLeft: false,
  muteRight: false,
};
const TEXT_STYLE =
  '<style>.tempo,.dir,.fing,.mNum,.harm,.reh{display:none}</style>';
const listeners = new Set<() => void>();
const shown: { view: View | null } = { view: null };

function readView(): View {
  try {
    const saved = JSON.parse(
      localStorage.getItem(VIEW_KEY) ?? '{}',
    ) as Partial<View>;

    return {
      plain: saved.plain === true,
      even: saved.even === true,
      muteLeft: saved.muteLeft === true,
      muteRight: saved.muteRight === true,
    };
  } catch {
    return FULL;
  }
}

function writeView(view: View) {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(view));

    return true;
  } catch {
    return false;
  }
}

export function getView() {
  shown.view ??= readView();

  return shown.view;
}

export function getFullView() {
  return FULL;
}

export function watchView(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function toggleView(option: keyof View) {
  const view = getView();

  shown.view = { ...view, [option]: !view[option] };
  writeView(shown.view);

  for (const listener of listeners) {
    listener();
  }
}

export function withoutText(svg: string) {
  return svg.replace('>', `>${TEXT_STYLE}`);
}
