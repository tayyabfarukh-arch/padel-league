import type { Metadata } from "next";
import { ClubShell } from "@/components/ClubShell";
import { getSelectedFriendCircle } from "@/lib/friend-circle-server";
import "./globals.css";
import "./night.css";
import "./club.css";

export const metadata: Metadata = {
 title: {default:"Padel Night | Pakistan Padel Community",template:"%s | Padel Night"},
 description:"Pakistan Padel Community tournaments, rankings, matches and player profiles"
};

export default function RootLayout({children}:{children:React.ReactNode}) {
 return <html lang="en"><body><ClubShell circle={getSelectedFriendCircle()}>{children}</ClubShell></body></html>;
}
