import { useRouter } from 'next/router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import useSWR from 'swr';

import { Code, DialogName, swrKeys } from '@/lib/constant';
import {
  DEFAULT_SETTINGS,
  fetchGoldPrices,
  getSettings,
  setSettings,
} from '@/lib/utils';

import type { Cedict, Price, Prices, StockPrices } from '@/lib/model';
import type { AppProps } from 'next/app';
import type { Dispatch } from 'react';

type Page = Pick<AppProps<Record<string, unknown>>, 'Component' | 'pageProps'>;
type DialogsState = Record<DialogName, boolean>;
type DialogsAction = [DialogName, boolean];

interface DialogsContextValue {
  state: DialogsState;
  dispatch: Dispatch<DialogsAction>;
}

const INITIAL_UNIT = 0;
const PADDING = 10;
const WINDOW_PROP = 0.25;
const PAGE_TRANSITION_DELAY = 1000;
const animateListeners = new Set<() => void>();
const subscribeAnimate = (listener: () => void) => {
  animateListeners.add(listener);

  return () => {
    animateListeners.delete(listener);
  };
};
const getAnimateSnapshot = () => getSettings().animate;
const getAnimateServerSnapshot = () => DEFAULT_SETTINGS.animate;
const dialogNames: string[] = Object.values(DialogName);
const initialDialogsState: DialogsState = {
  [DialogName.Analytics]: false,
  [DialogName.HCTK]: false,
};
const dialogsReducer = (
  state: Partial<DialogsState>,
  [name, open]: DialogsAction,
) => ({ ...state, [name]: open });

export const DialogsContext = createContext({} as DialogsContextValue);

export function useWindowSize() {
  const [size, setSize] = useState<[number, number] | null>(null);

  useEffect(() => {
    const handle = () => setSize([window.innerWidth, window.innerHeight]);

    window.addEventListener('resize', handle);

    handle();

    return () => window.removeEventListener('resize', handle);
  }, []);

  return size;
}

export function useUnit() {
  const size = useWindowSize();

  return size ? (Math.min(...size) - PADDING) * WINDOW_PROP : INITIAL_UNIT;
}

export function useAnimateSetting(): [boolean, () => void] {
  const animate = useSyncExternalStore(
    subscribeAnimate,
    getAnimateSnapshot,
    getAnimateServerSnapshot,
  );
  const toggle = useCallback(() => {
    setSettings({ animate: !animate });
    animateListeners.forEach((listener) => listener());
  }, [animate]);

  return [animate, toggle];
}

export function usePageTransition({ Component, pageProps }: Page) {
  const { events } = useRouter();
  const [held, setHeld] = useState<Page | null>(null);
  const [navigating, setNavigating] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const onStart = () => {
      clearTimeout(timer.current);
      setNavigating(true);
      setHeld((page) => page ?? { Component, pageProps });
      timer.current = setTimeout(() => setHeld(null), PAGE_TRANSITION_DELAY);
    };
    const onStop = () => setNavigating(false);

    events.on('routeChangeStart', onStart);
    events.on('routeChangeComplete', onStop);
    events.on('routeChangeError', onStop);

    return () => {
      events.off('routeChangeStart', onStart);
      events.off('routeChangeComplete', onStop);
      events.off('routeChangeError', onStop);
    };
  }, [events, Component, pageProps]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    page: held ?? { Component, pageProps },
    visible: navigating || held !== null,
  };
}

export function useCedict() {
  return useSWR<Cedict>(swrKeys.cedict).data;
}

export function usePrices(): Prices | undefined {
  const { data: stocks } = useSWR<StockPrices>(swrKeys.stockPrices);
  const { data: gold } = useSWR<Price[]>(swrKeys.goldPrices, fetchGoldPrices);

  return useMemo(
    () => (stocks && gold ? { ...stocks, [Code.GOLD]: gold } : undefined),
    [stocks, gold],
  );
}

export function useDialogs() {
  return useContext(DialogsContext);
}

export function useDialog(
  name: DialogName,
): [boolean, (open: boolean) => void] {
  const { state, dispatch } = useDialogs();
  const setOpen = useCallback(
    (open: boolean) => dispatch([name, open]),
    [dispatch, name],
  );

  return [state[name], setOpen];
}

export function useDialogsValue(): DialogsContextValue {
  const { query } = useRouter();
  const [overrides, dispatch] = useReducer(dialogsReducer, {});
  const requested =
    typeof query.dialog === 'string' ? query.dialog.toUpperCase() : '';

  return useMemo(
    () => ({
      state: {
        ...initialDialogsState,
        ...(dialogNames.includes(requested) ? { [requested]: true } : {}),
        ...overrides,
      },
      dispatch,
    }),
    [requested, overrides],
  );
}
