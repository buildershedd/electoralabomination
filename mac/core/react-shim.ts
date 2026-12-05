// The Mac app has no React: modules that import a hook only use it inside components we never call.
export const useSyncExternalStore = <T,>(_s: unknown, get: () => T) => get();
export const useMemo = <T,>(f: () => T) => f();
export const useState = <T,>(v: T) => [v, () => {}] as const;
export const useEffect = () => {};
export const useRef = <T,>(v: T) => ({ current: v });
export const useContext = () => undefined;
export const useCallback = <T,>(f: T) => f;
export const createContext = <T,>(v: T) => ({ Provider: null, value: v });
export default {};
