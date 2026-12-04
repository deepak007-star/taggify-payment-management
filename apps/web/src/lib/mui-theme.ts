"use client";

import { createTheme } from "@mui/material/styles";

/**
 * MUI X (Data Grid, Charts) share the app's tokens. The colour scheme follows the
 * `.light` / `.dark` class that next-themes sets on <html>, so both systems switch together.
 * Palette values mirror DESIGN.md §3.2.
 */
export const muiTheme = createTheme({
  cssVariables: { colorSchemeSelector: "class", cssVarPrefix: "mui" },
  colorSchemes: {
    light: {
      palette: {
        mode: "light",
        primary: { main: "#06707E", contrastText: "#FFFFFF" },
        secondary: { main: "#07899A" },
        success: { main: "#1B7A43" },
        warning: { main: "#8A5A00" },
        error: { main: "#B42318" },
        background: { default: "#FFFFFF", paper: "#FFFFFF" },
        text: { primary: "#202A2D", secondary: "#56676B" },
        divider: "#C9E3E7",
      },
    },
    dark: {
      palette: {
        mode: "dark",
        primary: { main: "#2BB3C4", contrastText: "#06262B" },
        secondary: { main: "#5CCAD8" },
        success: { main: "#5CC98A" },
        warning: { main: "#E5B35A" },
        error: { main: "#F0857A" },
        background: { default: "#0F1719", paper: "#172124" },
        text: { primary: "#E6EEF0", secondary: "#9DB0B4" },
        divider: "#2A3C40",
      },
    },
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: "var(--font-sans)",
    fontSize: 14,
    button: { textTransform: "none", fontWeight: 500 },
  },
  components: {
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none", backgroundColor: "transparent" } } },
  },
});
