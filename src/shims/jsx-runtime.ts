// Automatic JSX runtime on top of the global React UMD build (artifact build only).
import React from 'react';

type Props = Record<string, unknown> | null;
export const jsx = (type: React.ElementType, props: Props, key?: React.Key) =>
  React.createElement(type, key === undefined ? props : { ...props, key });
export const jsxs = jsx;
export const Fragment = React.Fragment;
