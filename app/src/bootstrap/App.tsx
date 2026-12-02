/**
 * El punto de composición de la app (U1 + U5): conecta `AuthGate`,
 * `SessionController`, `ContentGateway`, `ActivityGateway`, `DraftStore` y
 * `ServiceAvailability` cuando el servicio está configurado, conservando
 * Spotify PKCE y el respaldo local intactos.
 */
import type { SessionStatus } from "@melodify/app-session";
import { AppShell, type ScreenModule } from "@melodify/app-shell";
import { ThemeProvider } from "@melodify/design-system";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";

import { ActividadScreen } from "../screens/actividad/ActividadScreen";
import { CrearScreen } from "../screens/crear/CrearScreen";
import type { ScreenDependencies } from "../screens/dependencies";
import { DetalleObraScreen } from "../screens/detalle-obra/DetalleObraScreen";
import { DetalleOpinionScreen } from "../screens/detalle-opinion/DetalleOpinionScreen";
import { ExplorarScreen } from "../screens/explorar/ExplorarScreen";
import { InicioScreen } from "../screens/inicio/InicioScreen";
import { LoginScreen } from "../screens/login/LoginScreen";
import { PerfilScreen } from "../screens/perfil/PerfilScreen";
import {
  activityFeed,
  activityGateway,
  catalog,
  contentGateway,
  contentStore,
  sessionController,
} from "./instances";
import {
  appSession,
  draftStore,
  hasRemoteApi,
  serviceAvailability,
} from "./session";
import { defaultShellServices } from "./shell-services";

export type AppPhase = "arranque" | "login" | "inicio";

function screenDeps(): ScreenDependencies {
  if (hasRemoteApi) {
    return {
      session: appSession,
      content: contentStore,
      catalog,
      activity: activityFeed,
      gateway: contentGateway,
      activityGateway,
      availability: serviceAvailability,
      drafts: draftStore,
      sessionController,
    };
  }
  return {
    session: appSession,
    content: contentStore,
    catalog,
    activity: activityFeed,
  };
}

function InicioRoute() {
  return <InicioScreen {...screenDeps()} />;
}

function ActividadRoute() {
  return <ActividadScreen {...screenDeps()} />;
}

function DetalleObraRoute({ work }: { work: { workId: string } }) {
  return <DetalleObraScreen work={work} {...screenDeps()} />;
}

function DetalleOpinionRoute({
  opinion,
}: {
  opinion: { opinionId: string };
}) {
  return <DetalleOpinionScreen opinion={opinion} {...screenDeps()} />;
}

function PerfilRoute() {
  return <PerfilScreen {...screenDeps()} />;
}

function CrearRoute() {
  return <CrearScreen {...screenDeps()} />;
}

function ExplorarRoute() {
  return <ExplorarScreen catalog={catalog} />;
}

const screens: ScreenModule[] = [
  {
    name: "inicio",
    title: "Inicio",
    component: InicioRoute,
    details: [
      { kind: "work", component: DetalleObraRoute },
      { kind: "opinion", component: DetalleOpinionRoute },
    ],
  },
  {
    name: "explorar",
    title: "Explorar",
    component: ExplorarRoute,
    details: [{ kind: "work", component: DetalleObraRoute }],
  },
  { name: "crear", title: "Crear", component: CrearRoute },
  {
    name: "actividad",
    title: "Actividad",
    component: ActividadRoute,
    details: [{ kind: "opinion", component: DetalleOpinionRoute }],
  },
  {
    name: "perfil",
    title: "Perfil",
    component: PerfilRoute,
    details: [{ kind: "opinion", component: DetalleOpinionRoute }],
  },
];

export function App() {
  const session = appSession;
  const [phase, setPhase] = useState<AppPhase>("arranque");
  const [sessionStatus, setSessionStatus] =
    useState<SessionStatus>("signedOut");
  const [expiredHandle, setExpiredHandle] = useState<string>("");

  useEffect(() => {
    let active = true;

    async function boot(): Promise<void> {
      try {
        if (hasRemoteApi) {
          await sessionController.start();
        }
        const result = await session.getSession();

        if (!active) {
          return;
        }

        const view = result.code === 200 ? result.session : null;
        if (view?.status === "expired") {
          setSessionStatus("expired");
          setExpiredHandle(view.handle ?? "");
          setPhase("login");
          return;
        }

        const signedIn = view?.status === "signedIn";
        setSessionStatus(view?.status ?? "signedOut");
        setPhase(signedIn ? "inicio" : "login");
      } finally {
        await SplashScreen.hideAsync().catch(() => undefined);
      }
    }

    void boot();

    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (phase === "arranque") {
      return undefined;
    }

    return session.subscribeSession((view) => {
      setSessionStatus(view.status);
      if (view.status === "expired") {
        setExpiredHandle(view.handle ?? "");
        setPhase("login");
        return;
      }
      if (view.status === "signedIn") {
        setPhase("inicio");
        return;
      }
      if (view.status === "checking") {
        setSessionStatus("checking");
        return;
      }
      setPhase("login");
    });
  }, [phase, session]);

  if (phase === "arranque") {
    return null;
  }

  return (
    <ThemeProvider>
      <StatusBar style="auto" />
      <AppShell
        screens={screens}
        initialRoute="inicio"
        services={defaultShellServices}
        entry={
          phase === "login" ? (
            <LoginScreen
              session={hasRemoteApi ? sessionController : session}
              sessionStatus={sessionStatus}
              initialHandle={sessionStatus === "expired" ? expiredHandle : ""}
              onSignedIn={() => setPhase("inicio")}
            />
          ) : undefined
        }
      />
    </ThemeProvider>
  );
}
