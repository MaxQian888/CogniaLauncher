import {
  buildImportDiffSummary,
  validateImportPayload,
  type SettingsImportPayload,
} from "./import-validation";

describe("import-validation", () => {
  it("rejects invalid JSON payload", () => {
    const result = validateImportPayload("{invalid", { isTauri: false });
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe("json_parse_failed");
  });

  it("rejects non-object payload roots", () => {
    const result = validateImportPayload('[]', { isTauri: false });
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe('invalid_root');
  });

  it("rejects unsupported import versions", () => {
    const result = validateImportPayload(
      JSON.stringify({ version: '9.9', settings: {} }),
      { isTauri: false },
    );
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe('unsupported_version');
  });

  it("rejects v2.0 payload in non-tauri mode", () => {
    const payload = JSON.stringify({
      version: "2.0",
      backendConfig: "a=b",
    });
    const result = validateImportPayload(payload, { isTauri: false });
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe("desktop_required");
  });

  it("rejects v2.0 payloads without a backendConfig string", () => {
    const result = validateImportPayload(
      JSON.stringify({ version: '2.0', backendConfig: '' }),
      { isTauri: true },
    );
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe('invalid_settings_shape');
  });

  it("accepts valid v2.0 desktop payloads", () => {
    const result = validateImportPayload(
      JSON.stringify({
        version: '2.0',
        backendConfig: 'updates.check_on_start=true',
        appSettings: { notifyOnUpdates: false },
        appearancePresets: [{ id: 'preset-1' }],
        appearanceActivePresetId: 'preset-1',
      }),
      { isTauri: true },
    );
    expect(result.valid).toBe(true);
    expect(result.payload).toMatchObject({
      version: '2.0',
      backendConfig: 'updates.check_on_start=true',
      appearanceActivePresetId: 'preset-1',
    });
  });

  it("rejects v1 payloads that omit the settings object", () => {
    const result = validateImportPayload(JSON.stringify({ version: '1.0' }), {
      isTauri: false,
    });
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe('invalid_settings_shape');
  });

  it("rejects non-string values in v1 settings payload", () => {
    const payload = JSON.stringify({
      settings: {
        "network.timeout": 30,
      },
    });
    const result = validateImportPayload(payload, { isTauri: false });
    expect(result.valid).toBe(false);
    expect(result.issues[0]?.code).toBe("invalid_setting_value");
  });

  it("returns an empty diff when v1 settings match the baseline", () => {
    const payload: SettingsImportPayload = {
      version: '1.0',
      settings: {
        'network.timeout': '30',
      },
    };

    expect(buildImportDiffSummary(payload, {
      'network.timeout': '30',
    })).toEqual({
      changedKeys: [],
      affectedSections: [],
      skippedBackendConfig: false,
    });
  });

  it("builds diff summary for changed v1 keys and sections", () => {
    const payload: SettingsImportPayload = {
      version: "1.0",
      settings: {
        "network.timeout": "20",
        "updates.notify": "false",
        "mirrors.npm": "https://registry.npmjs.org",
      },
    };

    const summary = buildImportDiffSummary(payload, {
      "network.timeout": "30",
      "updates.notify": "true",
      "mirrors.npm": "https://registry.npmjs.org",
    });

    expect(summary.changedKeys).toEqual([
      "network.timeout",
      "updates.notify",
    ]);
    expect(summary.affectedSections).toEqual(["network", "updates"]);
  });

  it("treats v2 imports as affecting every non-system section", () => {
    const summary = buildImportDiffSummary(
      {
        version: '2.0',
        backendConfig: 'updates.notify=true',
      },
      {},
    );

    expect(summary.changedKeys).toEqual([]);
    expect(summary.affectedSections).toContain('updates');
    expect(summary.affectedSections).not.toContain('system');
  });

  describe("v3 envelope", () => {
    const v3Desktop = {
      version: "3.0",
      exportedAt: "2026-06-05T00:00:00.000Z",
      settings: { "network.timeout": "20" },
      backendConfig: "network.timeout = 20",
      appSettings: { notifyOnUpdates: false },
      appearancePresets: [{ id: "preset-1" }],
      appearanceActivePresetId: "preset-1",
    };

    it("accepts a full v3 payload on desktop without warnings", () => {
      const result = validateImportPayload(JSON.stringify(v3Desktop), {
        isTauri: true,
      });
      expect(result.valid).toBe(true);
      expect(result.warnings).toEqual([]);
      expect(result.payload).toMatchObject({
        version: "3.0",
        settings: { "network.timeout": "20" },
        backendConfig: "network.timeout = 20",
      });
    });

    it("accepts a v3 payload with backendConfig on web as degraded with a warning", () => {
      const result = validateImportPayload(JSON.stringify(v3Desktop), {
        isTauri: false,
      });
      expect(result.valid).toBe(true);
      expect(result.warnings?.[0]?.code).toBe("backend_config_skipped");
      expect(result.payload).toMatchObject({ version: "3.0" });
    });

    it("accepts a v3 payload without backendConfig in both modes", () => {
      const noBackend = { ...v3Desktop, backendConfig: undefined };
      for (const isTauri of [true, false]) {
        const result = validateImportPayload(JSON.stringify(noBackend), { isTauri });
        expect(result.valid).toBe(true);
        expect(result.warnings).toEqual([]);
      }
    });

    it("rejects v3 payloads without a settings object", () => {
      const result = validateImportPayload(
        JSON.stringify({ version: "3.0", backendConfig: "a = 1" }),
        { isTauri: true },
      );
      expect(result.valid).toBe(false);
      expect(result.issues[0]?.code).toBe("invalid_settings_shape");
    });

    it("rejects v3 payloads with non-string setting values", () => {
      const result = validateImportPayload(
        JSON.stringify({ version: "3.0", settings: { "network.timeout": 20 } }),
        { isTauri: true },
      );
      expect(result.valid).toBe(false);
      expect(result.issues[0]?.code).toBe("invalid_setting_value");
    });

    it("rejects v3 payloads with a non-string backendConfig", () => {
      const result = validateImportPayload(
        JSON.stringify({ version: "3.0", settings: {}, backendConfig: 42 }),
        { isTauri: true },
      );
      expect(result.valid).toBe(false);
      expect(result.issues[0]?.code).toBe("invalid_settings_shape");
    });

    it("still rejects pure-v2 payloads on web (backward compat)", () => {
      const result = validateImportPayload(
        JSON.stringify({ version: "2.0", backendConfig: "a = 1" }),
        { isTauri: false },
      );
      expect(result.valid).toBe(false);
      expect(result.issues[0]?.code).toBe("desktop_required");
    });

    it("diffs v3 like v2 on desktop when backendConfig applies", () => {
      const summary = buildImportDiffSummary(
        {
          version: "3.0",
          settings: { "network.timeout": "20" },
          backendConfig: "network.timeout = 20",
        },
        { "network.timeout": "30" },
        { isTauri: true },
      );

      expect(summary.skippedBackendConfig).toBe(false);
      expect(summary.changedKeys).toEqual(["network.timeout"]);
      // Full TOML replaces everything → all non-system sections affected.
      expect(summary.affectedSections).toContain("updates");
      expect(summary.affectedSections).not.toContain("system");
    });

    it("diffs v3 by settings only on web and flags the skipped backendConfig", () => {
      const summary = buildImportDiffSummary(
        {
          version: "3.0",
          settings: { "network.timeout": "20" },
          backendConfig: "network.timeout = 20",
        },
        { "network.timeout": "30" },
        { isTauri: false },
      );

      expect(summary.skippedBackendConfig).toBe(true);
      expect(summary.changedKeys).toEqual(["network.timeout"]);
      expect(summary.affectedSections).toEqual(["network"]);
    });

    it("diffs v3 without backendConfig by settings in both modes", () => {
      const summary = buildImportDiffSummary(
        { version: "3.0", settings: { "network.timeout": "20" } },
        { "network.timeout": "30" },
        { isTauri: true },
      );

      expect(summary.skippedBackendConfig).toBe(false);
      expect(summary.affectedSections).toEqual(["network"]);
    });
  });
});
