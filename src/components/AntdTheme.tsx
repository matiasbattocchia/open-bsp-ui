import { useSyncExternalStore, type ReactNode } from "react";
import { ConfigProvider, theme } from "antd";
import { StyleProvider } from "@ant-design/cssinjs";

// The system's choice, which the `.dark` class follows (main.tsx).
const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(onChange: () => void) {
  darkQuery.addEventListener("change", onChange);
  return () => darkQuery.removeEventListener("change", onChange);
}

// global.css's primary, popover and popover-foreground, in hex: antd computes
// its shades from these and reads no oklch.
const LIGHT = {
  colorPrimary: "#cb6441",
  colorBgElevated: "#ffffff",
  colorTextBase: "#29271b",
};

const DARK = {
  colorPrimary: "#d87757",
  colorBgElevated: "#303030",
  colorTextBase: "#e4e4e4",
};

/**
 * antd's popups (menus, popovers) in the app's colors, light or dark. Its
 * styles go in the `antd` layer global.css orders below the app's.
 */
export default function AntdTheme({ children }: { children: ReactNode }) {
  const dark = useSyncExternalStore(subscribe, () => darkQuery.matches);

  return (
    <StyleProvider layer>
      <ConfigProvider
        theme={{
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: dark ? DARK : LIGHT,
        }}
      >
        {children}
      </ConfigProvider>
    </StyleProvider>
  );
}
