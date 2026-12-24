import React, {useState} from 'react';
import OriginalContent from '@theme-original/DocSidebar/Desktop/Content';
import type {Props} from '@theme/DocSidebar/Desktop/Content';
import type {PropSidebarItem} from '@docusaurus/plugin-content-docs';

// Keep the item's original URL, label and ancestors, including duplicate labels
// such as Overview. Search only the current manual, independently of Ctrl+K.
function filterItems(items: Props['sidebar'], query: string): PropSidebarItem[] {
  const matches: PropSidebarItem[] = [];
  let heading: PropSidebarItem | undefined;
  let wholeSection = false;
  for (const item of items) {
    if (item.type === 'html') {
      heading = item;
      wholeSection = String(item.customProps?.sectionTitle ?? '').toLowerCase().includes(query);
      continue;
    }
    const self = wholeSection || item.label.toLowerCase().includes(query);
    const children = item.type === 'category' ? filterItems(item.items, query) : [];
    if (!self && !children.length) continue;
    if (heading) {
      matches.push(heading);
      heading = undefined;
    }
    if (item.type === 'category' && children.length && !wholeSection) {
      matches.push({...item, items: children, collapsed: false, collapsible: false});
    } else {
      matches.push(item);
    }
  }
  return matches;
}

export default function SidebarContent(props: Props): React.JSX.Element {
  const [value, setValue] = useState('');
  const query = value.trim().toLowerCase();
  const sidebar = query ? filterItems(props.sidebar, query) : props.sidebar;
  const input = React.useRef<HTMLInputElement>(null);
  function clear() {
    setValue('');
    input.current?.focus();
  }
  return (
    <>
      <div className="kb-filter">
        <input type="search" ref={input} placeholder="Filter by name" aria-label="Filter by name"
          autoComplete="off" spellCheck={false} value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {if (event.key === 'Escape') clear();}} />
        {value && <button type="button" onClick={clear} aria-label="Clear filter">
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>}
      </div>
      {sidebar.length === 0 && <p className="kb-no-results" role="status">No matching titles</p>}
      <OriginalContent key={query || undefined} {...props} sidebar={sidebar} />
    </>
  );
}
