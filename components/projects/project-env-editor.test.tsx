import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProjectEnvEditor } from "./project-env-editor";

jest.mock("@/components/providers/locale-provider", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

describe("ProjectEnvEditor", () => {
  it("renders existing vars, unset vars, dotenv files and PATH additions", () => {
    render(
      <ProjectEnvEditor
        vars={{ NODE_ENV: "dev" }}
        unset={["LEGACY"]}
        files={[".env"]}
        pathAdd={["./bin"]}
        onSave={jest.fn()}
      />,
    );
    expect(screen.getByText("NODE_ENV")).toBeInTheDocument();
    expect(screen.getByText("LEGACY")).toBeInTheDocument();
    expect(screen.getByText(".env")).toBeInTheDocument();
    expect(screen.getByText("./bin")).toBeInTheDocument();
  });

  it("saves the current draft when Save is clicked", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(
      <ProjectEnvEditor
        vars={{ NODE_ENV: "dev" }}
        unset={[]}
        files={[".env"]}
        pathAdd={[]}
        onSave={onSave}
      />,
    );
    fireEvent.click(screen.getByText("projects.env.save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({ NODE_ENV: "dev" }, [], [".env"], []);
  });

  it("adds a PATH addition via its list editor", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(
      <ProjectEnvEditor
        vars={{}}
        unset={[]}
        files={[]}
        pathAdd={[]}
        onSave={onSave}
      />,
    );
    const input = screen.getByPlaceholderText("./bin");
    fireEvent.change(input, { target: { value: "./node_modules/.bin" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("./node_modules/.bin")).toBeInTheDocument();

    fireEvent.click(screen.getByText("projects.env.save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({}, [], [], ["./node_modules/.bin"]);
  });

  it("adds an unset variable via its list editor", async () => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    render(
      <ProjectEnvEditor
        vars={{}}
        unset={[]}
        files={[]}
        pathAdd={[]}
        onSave={onSave}
      />,
    );
    const input = screen.getByPlaceholderText("LEGACY_VAR");
    fireEvent.change(input, { target: { value: "OLD_FLAG" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("OLD_FLAG")).toBeInTheDocument();

    fireEvent.click(screen.getByText("projects.env.save"));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({}, ["OLD_FLAG"], [], []);
  });
});
