"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from "@/components/ui/navigation-menu";

const links = [
  { href: "/admin", title: "Товары", exact: true },
  { href: "/admin/categories", title: "Категории" },
  { href: "/admin/suppliers", title: "Поставщики" },
  { href: "/admin/settings", title: "Настройки" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <NavigationMenu>
      <NavigationMenuList>
        {links.map((link) => {
          const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
          return (
            <NavigationMenuItem key={link.href}>
              <NavigationMenuLink asChild active={active}>
                <Link href={link.href}>{link.title}</Link>
              </NavigationMenuLink>
            </NavigationMenuItem>
          );
        })}
      </NavigationMenuList>
    </NavigationMenu>
  );
}
