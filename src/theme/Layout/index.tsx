import React, {type ReactNode} from 'react';
import {useLocation} from '@docusaurus/router';
import OriginalLayout from '@theme-original/Layout';
import type {Props} from '@theme/Layout';
import versions from '../../../data/openapi-versions.json';

// Scalar mounts asynchronously. Let Docusaurus own the same version title
// during SSR and hydration so its default title cannot overwrite Scalar's.
const apiTitles = new Map(versions.versions.map(({route, title}) => [route, title]));

export default function Layout(props: Props): ReactNode {
  const {pathname} = useLocation();
  const title = apiTitles.get(pathname.replace(/\/$/, '')) ?? props.title;
  return <OriginalLayout {...props} title={title} />;
}
