"use client";

import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";
import { useAppStore } from "@/store/useAppStore";
import { WS_URL } from "@/lib/constants";
import type { Aircraft, Vessel, ConflictEvent, NewsEvent } from "@/types";

export function useWebSocket(): void {
  const socketRef = useRef<Socket | null>(null);
  const {setConnected,setNews,setConflicts}=useAppStore();

  useEffect(() => {
    const socket = io(WS_URL, {
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      console.info("[WS] Connected to CNR backend");
    });

    socket.on("disconnect", (reason) => {
      setConnected(false);
      console.warn("[WS] Disconnected:", reason);
    });

    socket.on("connect_error", (err) => {
      console.warn("[WS] Connection error:", err.message);
    });

    socket.on("hotspots:update", hotspots => useAppStore.setState({hotspots}));
    socket.on("conflicts:update", (rows: ConflictEvent[]) => setConflicts(rows));
    socket.on("news:update", (rows: NewsEvent[]) => setNews(rows));
    return () => { socket.disconnect(); socketRef.current=null; };
  },[setConnected,setNews,setConflicts]);
}
