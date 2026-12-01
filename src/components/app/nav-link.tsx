"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

type NavLinkProps = {
  href: string;
  segment: string;
  className: string;
  activeClassName: string;
  inactiveClassName: string;
  children: ReactNode;
};

function revealInScrollableList(link: HTMLElement) {
  const list = link.closest("ul");
  if (!list || list.scrollWidth <= list.clientWidth) return;

  const linkRect = link.getBoundingClientRect();
  const listRect = list.getBoundingClientRect();
  if (linkRect.left < listRect.left) {
    list.scrollLeft -= listRect.left - linkRect.left;
  } else if (linkRect.right > listRect.right) {
    list.scrollLeft += linkRect.right - listRect.right;
  }
}

export function NavLink({
  href,
  segment,
  className,
  activeClassName,
  inactiveClassName,
  children,
}: NavLinkProps) {
  const isActive = useSelectedLayoutSegment() === segment;
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (isActive && linkRef.current) revealInScrollableList(linkRef.current);
  }, [isActive]);

  return (
    <Link
      ref={linkRef}
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={`${className} ${isActive ? activeClassName : inactiveClassName}`}
    >
      {children}
    </Link>
  );
}
