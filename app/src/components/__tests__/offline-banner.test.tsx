import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@melodify/design-system";

import { OfflineBanner, OFFLINE_MESSAGE } from "../OfflineBanner";

/**
 * El aviso de sin conexión de las cuatro pantallas (BR10.5): un solo texto, exacto,
 * y su «Reintentar» enganchado a la resolución de portadas.
 */
function renderBanner(onRetry = jest.fn()) {
  render(
    <ThemeProvider scheme="light">
      <OfflineBanner onRetry={onRetry} />
    </ThemeProvider>,
  );

  return onRetry;
}

describe("OfflineBanner", () => {
  it("pinta el texto único de sin conexión", () => {
    renderBanner();

    expect(screen.getByText(OFFLINE_MESSAGE)).toBeVisible();
    expect(OFFLINE_MESSAGE).toBe(
      "Sin conexión. Estás viendo lo último que cargamos.",
    );
  });

  it("se anuncia como alerta, no solo por color", () => {
    renderBanner();

    expect(screen.getByTestId("banner").props.accessibilityRole).toBe("alert");
  });

  it("tocar «Reintentar» pide reintentar las portadas", () => {
    const onRetry = renderBanner();

    fireEvent.press(screen.getByTestId("banner-action"));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("la acción se llama «Reintentar», como el resto de los errores", () => {
    renderBanner();

    expect(screen.getByTestId("banner-action")).toHaveTextContent("Reintentar");
  });

  it("no reintenta solo al aparecer: el reintento es de la persona", () => {
    const onRetry = renderBanner();

    expect(onRetry).not.toHaveBeenCalled();
  });
});

/**
 * Las dos props opcionales de la 1.3.0: Crear pinta su propio texto y, cuando el
 * aviso no tiene acción que ofrecer, no se inventa un «Reintentar» vacío.
 */
describe("OfflineBanner 1.3.0", () => {
  it("acepta el texto de Crear y lo pinta tal cual", () => {
    render(
      <ThemeProvider scheme="light">
        <OfflineBanner
          message="Sin conexión. Puedes opinar sobre las obras de ejemplo."
        />
      </ThemeProvider>,
    );

    expect(
      screen.getByText(
        "Sin conexión. Puedes opinar sobre las obras de ejemplo.",
      ),
    ).toBeVisible();
  });

  it("sin reintento no pinta acción", () => {
    render(
      <ThemeProvider scheme="light">
        <OfflineBanner message="Sin conexión." />
      </ThemeProvider>,
    );

    expect(screen.queryByTestId("banner-action")).toBeNull();
  });
});

describe("OfflineBanner u5-app-adapter (disponibilidad del servicio)", () => {
  it("permanece oculto cuando available es true", () => {
    render(
      <ThemeProvider scheme="light">
        <OfflineBanner available />
      </ThemeProvider>,
    );

    expect(screen.queryByTestId("banner")).toBeNull();
  });

  it("pinta «Comprobando el servicio…» sin acción cuando retrying es true", () => {
    render(
      <ThemeProvider scheme="light">
        <OfflineBanner available={false} retrying onRetry={jest.fn()} />
      </ThemeProvider>,
    );

    expect(screen.getByText("Comprobando el servicio…")).toBeVisible();
    expect(screen.queryByTestId("banner-action")).toBeNull();
  });

  it("pinta el aviso de servicio caído con «Reintentar» cuando available es false", () => {
    const onRetry = jest.fn();
    render(
      <ThemeProvider scheme="light">
        <OfflineBanner available={false} readOnly onRetry={onRetry} />
      </ThemeProvider>,
    );

    expect(
      screen.getByText("El servicio no responde. Estás viendo contenido de ejemplo."),
    ).toBeVisible();
    fireEvent.press(screen.getByTestId("banner-action"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
