import { useState, useRef, useEffect } from "react";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  Database,
  FileSpreadsheet,
  Globe,
  MessageSquare,
  Plus,
  Server,
  Trash2,
} from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import {
  type Control,
  useFieldArray,
  type FieldValues,
  type UseFormRegister,
  useWatch,
  type UseFormSetValue,
} from "react-hook-form";
import SectionBody from "@/components/SectionBody";
import SectionItem from "@/components/SectionItem";
import SelectField from "@/components/SelectField";
import Switch from "@/components/Switch";
import type {
  LocalMCPToolConfig,
  LocalHTTPToolConfig,
  LocalSQLToolConfig,
  LocalFunctionToolConfig,
  SQLToolConfig,
  ToolConfig,
} from "@/supabase/client";
import { useCurrentAgent } from "@/queries/useAgents";
import { readApiKey, useApiKeys, useCreateApiKey } from "@/queries/useApiKeys";
import type { OAuthCallbackMessage } from "@/routes/oauth/callback";

/**
 * The slice of the agent form this section owns. React Hook Form resolves
 * field-name types (`Path<T>`) against a concrete form shape and cannot do it
 * through a generic one, so everything below is written against this shape.
 */
export type ToolsForm = { extra?: { tools?: ToolConfig[] } | null };

// A tool's label as agent-client names its server: lowercase, unaccented,
// symbols as `_`. Two labels alike would be one server, and are refused.
const labelKey = (label: string) =>
  label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]/g, "_");

// Whether another of the agent's tools has a label alike this one's.
function useLabelTaken(control: Control<ToolsForm>, index: number) {
  const tools = useWatch({ control, name: "extra.tools" }) ?? [];
  const tool = tools[index];
  const label = tool && "label" in tool ? tool.label?.trim() : "";
  return (
    !!label &&
    tools.some(
      (other, i) =>
        i !== index &&
        "label" in other &&
        !!other.label &&
        labelKey(other.label.trim()) === labelKey(label),
    )
  );
}

type ToolsSectionProps = {
  control: Control<ToolsForm>;
  register: UseFormRegister<ToolsForm>;
  setValue: UseFormSetValue<ToolsForm>;
};

type EditorState =
  | { type: "closed" }
  | { type: "new-selection" }
  | { type: "mcp"; index: number }
  | { type: "google-mcp"; index: number }
  | { type: "openbsp-mcp"; index: number }
  | { type: "http"; index: number }
  | { type: "sql"; index: number };

export default function ToolsSection<T extends FieldValues & ToolsForm>(props: {
  control: Control<T>;
  register: UseFormRegister<T>;
  setValue: UseFormSetValue<T>;
}) {
  // RHF's handles are invariant in the form type, so a `Control<AIAgentUpdate>`
  // is not a `Control<ToolsForm>` even though the shapes agree. The constraint
  // above is what checks the caller; this is the only cast in the file.
  const { control, register, setValue } = props as unknown as ToolsSectionProps;

  const { translate: t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [editor, setEditor] = useState<EditorState>({ type: "closed" });

  // useFieldArray for structure (IDs) and operations (append/remove)
  const { fields, append, remove, update } = useFieldArray({
    control,
    name: "extra.tools",
  });

  // useWatch for current values (fields has stale data after edits via register)
  const toolsValues = useWatch({ control, name: "extra.tools" }) || [];

  // Combine fields (for IDs) with watched values (for current data)
  const allTools = fields.map((field, index) => ({
    ...(toolsValues[index] || field),
    id: field.id,
    _index: index,
  }));

  const mcpClients = allTools.filter((tool) => tool.type === "mcp");

  const googleTools = mcpClients.filter((tool) =>
    ["calendar", "sheets"].includes(tool.config.product ?? ""),
  );

  const openbspTools = mcpClients.filter(
    (tool) => tool.config.product === "openbsp",
  );

  // Anything not claimed above (including an unset product) is a plain client.
  const mcpTools = mcpClients.filter(
    (tool) =>
      !["calendar", "sheets", "openbsp"].includes(tool.config.product ?? ""),
  );

  const httpTools = allTools.filter((tool) => tool.type === "http");

  const sqlTools = allTools.filter((tool) => tool.type === "sql");

  // Simple tools (function type) - only one instance of each allowed
  type SimpleToolName = "calculator";

  const hasSimpleTool = (name: SimpleToolName): boolean => {
    return toolsValues.some(
      (tool) => tool.type === "function" && tool.name === name,
    );
  };

  const toggleSimpleTool = (name: SimpleToolName) => {
    if (hasSimpleTool(name)) {
      // Remove the tool
      const index = toolsValues.findIndex(
        (tool) => tool.type === "function" && tool.name === name,
      );
      if (index !== -1) {
        remove(index);
      }
    } else {
      // Add the tool
      const newTool: LocalFunctionToolConfig = {
        provider: "local",
        type: "function",
        name,
      };
      append(newTool);
    }
  };

  const handleAddMCP = () => {
    const newTool: LocalMCPToolConfig = {
      provider: "local",
      type: "mcp",
      label: "",
      config: { url: "" },
    };
    append(newTool);
    setEditor({ type: "mcp", index: fields.length });
  };

  const handleAddHTTP = () => {
    const newTool: LocalHTTPToolConfig = {
      provider: "local",
      type: "http",
      label: "",
      config: {
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      },
    };
    append(newTool);
    setEditor({ type: "http", index: fields.length });
  };

  const handleAddSQL = () => {
    const newTool: LocalSQLToolConfig = {
      provider: "local",
      type: "sql",
      label: "",
      config: { driver: "libsql", url: "" },
    };
    append(newTool);
    setEditor({ type: "sql", index: fields.length });
  };

  const handleAddGoogle = (product: "calendar" | "sheets") => {
    const defaultTools =
      product === "calendar"
        ? [
            "list_calendars",
            "list_events",
            "check_availability",
            "create_event",
            "update_event",
            "delete_event",
          ]
        : [
            "list_authorized_files",
            "get_spreadsheet",
            "get_sheet_schema",
            "describe_sheet",
            "search_rows",
            "read_sheet",
            "write_sheet",
            "append_rows",
            "create_spreadsheet",
            "semantic_search",
          ];

    const newTool: LocalMCPToolConfig = {
      provider: "local",
      type: "mcp",
      label: "",
      config: {
        url: "https://g.mcp.openbsp.dev/mcp",
        product,
        allowed_tools: defaultTools,
      },
    };
    append(newTool);
    setEditor({ type: "google-mcp", index: fields.length });
  };

  const handleAddOpenBSP = () => {
    const defaultTools = [
      "list_conversations",
      "fetch_conversation",
      "search_contacts",
      "list_accounts",
      "send_message",
      "list_templates",
      "fetch_template",
    ];
    const newTool: LocalMCPToolConfig = {
      provider: "local",
      type: "mcp",
      label: "",
      config: {
        url: `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/mcp`,
        product: "openbsp",
        allowed_tools: defaultTools,
      },
    };
    append(newTool);
    setEditor({ type: "openbsp-mcp", index: fields.length });
  };

  const handleDeleteTool = (index: number) => {
    remove(index);
  };

  const handleBack = () => {
    setIsOpen(false);
    setEditor({ type: "closed" });
  };

  const isEditing = editor.type !== "closed";

  return (
    <>
      {/* Trigger - navigation style */}
      <button
        type="button"
        className="text w-full flex justify-between items-center text-left"
        onClick={() => setIsOpen(true)}
      >
        <div className="flex flex-col gap-[2px]">
          <span className="text-foreground">{t("Herramientas")}</span>
          <span className="text-muted-foreground text-[14px]">
            {allTools.length > 0
              ? `${allTools.length} ${allTools.length === 1 ? t("herramienta") : t("herramientas")}`
              : t("Ninguna")}
          </span>
        </div>
        <ChevronRight className="w-[20px] h-[20px] text-muted-foreground shrink-0" />
      </button>

      {/* Tools List Modal */}
      {isOpen && !isEditing && (
        <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
          <div className="header items-center truncate shrink-0">
            <button
              type="button"
              className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px]"
              title={t("Volver")}
              onClick={handleBack}
            >
              <ArrowLeft className="w-[24px] h-[24px]" />
            </button>
            <div className="text-[16px]">{t("Herramientas")}</div>
          </div>

          <SectionBody>
            {/* Add button */}
            <SectionItem
              title={t("Agregar herramienta")}
              aside={
                <div className="p-[8px] bg-primary/10 rounded-full">
                  <Plus className="w-[24px] h-[24px] text-primary" />
                </div>
              }
              onClick={() => setEditor({ type: "new-selection" })}
            />

            {/* Google Tools */}
            {googleTools.map((tool) => (
              <SectionItem
                key={tool.id}
                title={tool.label || t("Sin nombre")}
                description={tool.config.url || t("Sin URL")}
                aside={
                  <div className="p-[8px] bg-muted rounded-full">
                    {tool.config.product === "calendar" ? (
                      <Calendar className="w-[24px] h-[24px] text-muted-foreground" />
                    ) : (
                      <FileSpreadsheet className="w-[24px] h-[24px] text-muted-foreground" />
                    )}
                  </div>
                }
                onClick={() =>
                  setEditor({ type: "google-mcp", index: tool._index })
                }
              />
            ))}

            {/* OpenBSP Tools */}
            {openbspTools.map((tool) => (
              <SectionItem
                key={tool.id}
                title={tool.label || t("Sin nombre")}
                description={tool.config.url || t("Sin URL")}
                aside={
                  <div className="p-[8px] bg-muted rounded-full">
                    <MessageSquare className="w-[24px] h-[24px] text-muted-foreground" />
                  </div>
                }
                onClick={() =>
                  setEditor({ type: "openbsp-mcp", index: tool._index })
                }
              />
            ))}

            {/* Existing MCP Clients */}
            {mcpTools.map((tool) => (
              <SectionItem
                key={tool.id}
                title={tool.label || t("Sin nombre")}
                description={tool.config.url || t("Sin URL")}
                aside={
                  <div className="p-[8px] bg-muted rounded-full">
                    <Server className="w-[24px] h-[24px] text-muted-foreground" />
                  </div>
                }
                onClick={() => setEditor({ type: "mcp", index: tool._index })}
              />
            ))}

            {/* Existing HTTP Clients */}
            {httpTools.map((tool) => (
              <SectionItem
                key={tool.id}
                title={tool.label || t("Sin nombre")}
                description={tool.config.url || t("Sin URL base")}
                aside={
                  <div className="p-[8px] bg-muted rounded-full">
                    <Globe className="w-[24px] h-[24px] text-muted-foreground" />
                  </div>
                }
                onClick={() => setEditor({ type: "http", index: tool._index })}
              />
            ))}

            {/* Existing SQL Clients */}
            {sqlTools.map((tool) => {
              // Format: driver://host/db
              const { config } = tool;
              const desc =
                "url" in config
                  ? `libsql://${config.url.replace(/^.*:\/\//, "")}`
                  : `${config.driver}://${config.host || "localhost"}/${config.database || ""}`;

              return (
                <SectionItem
                  key={tool.id}
                  title={tool.label || t("Sin nombre")}
                  description={desc}
                  aside={
                    <div className="p-[8px] bg-muted rounded-full">
                      <Database className="w-[24px] h-[24px] text-muted-foreground" />
                    </div>
                  }
                  onClick={() => setEditor({ type: "sql", index: tool._index })}
                />
              );
            })}

            {/* Simple Tools (Toggles) */}

            <div className="flex flex-col gap-[24px] pl-[10px] mt-[6px]">
              <div className="border-t border-border" />

              {/* Calculator */}
              {/* Calculator */}
              <label className="flex items-center gap-[12px] cursor-pointer justify-between">
                <div className="flex flex-col gap-[2px]">
                  <div className="text-foreground">{t("Calculadora")}</div>
                  <p className="text-muted-foreground text-[14px]">
                    {t("Evita errores de cálculo en LLMs")}
                  </p>
                </div>
                <Switch
                  checked={hasSimpleTool("calculator")}
                  onCheckedChange={() => toggleSimpleTool("calculator")}
                  className="mt-[4px]"
                />
              </label>
            </div>
          </SectionBody>
        </div>
      )}

      {/* New Tool Selection */}
      {isOpen && editor.type === "new-selection" && (
        <NewToolSelection
          onBack={() => setEditor({ type: "closed" })}
          onAddMCP={handleAddMCP}
          onAddHTTP={handleAddHTTP}
          onAddSQL={handleAddSQL}
          onAddGoogle={handleAddGoogle}
          onAddOpenBSP={handleAddOpenBSP}
        />
      )}

      {/* Google MCP Client Editor */}
      {isOpen && editor.type === "google-mcp" && (
        <GoogleMCPClientEditor
          index={editor.index}
          register={register}
          control={control}
          setValue={setValue}
          updateTool={(idx, data) => update(idx, data)}
          onDelete={() => {
            handleDeleteTool(editor.index);
            setEditor({ type: "closed" });
          }}
          onBack={() => setEditor({ type: "closed" })}
        />
      )}

      {/* OpenBSP MCP Client Editor */}
      {isOpen && editor.type === "openbsp-mcp" && (
        <OpenBSPMCPClientEditor
          index={editor.index}
          register={register}
          control={control}
          setValue={setValue}
          onDelete={() => {
            handleDeleteTool(editor.index);
            setEditor({ type: "closed" });
          }}
          onBack={() => setEditor({ type: "closed" })}
        />
      )}

      {/* MCP Client Editor */}
      {isOpen && editor.type === "mcp" && (
        <MCPClientEditor
          index={editor.index}
          register={register}
          control={control}
          onDelete={() => {
            handleDeleteTool(editor.index);
            setEditor({ type: "closed" });
          }}
          onBack={() => setEditor({ type: "closed" })}
        />
      )}

      {/* HTTP Client Editor */}
      {isOpen && editor.type === "http" && (
        <HTTPClientEditor
          index={editor.index}
          register={register}
          control={control}
          onDelete={() => {
            handleDeleteTool(editor.index);
            setEditor({ type: "closed" });
          }}
          onBack={() => setEditor({ type: "closed" })}
        />
      )}

      {/* SQL Client Editor */}
      {isOpen && editor.type === "sql" && (
        <SQLClientEditor
          index={editor.index}
          register={register}
          control={control}
          setValue={setValue}
          onDelete={() => {
            handleDeleteTool(editor.index);
            setEditor({ type: "closed" });
          }}
          onBack={() => setEditor({ type: "closed" })}
        />
      )}
    </>
  );
}

// MCP Client Editor
function MCPClientEditor({
  index,
  register,
  control,
  onDelete,
  onBack,
}: {
  index: number;
  register: UseFormRegister<ToolsForm>;
  control: Control<ToolsForm>;
  onDelete: () => void;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();

  const label =
    (useWatch({
      control,
      name: `extra.tools.${index}.label`,
    }) as string) || "";
  const url =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.url`,
    }) as string) || "";

  const taken = useLabelTaken(control, index);
  const isValid = !taken && label.trim() !== "" && url.trim() !== "";
  const isEmpty = label.trim() === "" && url.trim() === "";

  // Allow back if valid OR if unchanged (empty) - empty tools get deleted
  const canGoBack = isValid || isEmpty;

  const handleBack = () => {
    if (isEmpty) {
      onDelete(); // Delete empty tool
    } else {
      onBack();
    }
  };

  return (
    <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
      <div className="header items-center truncate shrink-0">
        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px] disabled:opacity-30 disabled:hover:bg-transparent"
          title={
            canGoBack
              ? t("Volver")
              : t("Volver") + " - " + t("Completa los campos requeridos")
          }
          onClick={handleBack}
          disabled={!canGoBack}
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </button>
        <div className="text-[16px]">
          {label ? t("Editar cliente MCP") : t("Agregar cliente MCP")}
        </div>

        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted ml-auto"
          title={t("Eliminar")}
          onClick={onDelete}
        >
          <Trash2 className="w-[24px] h-[24px]" />
        </button>
      </div>

      <SectionBody className="gap-[24px] pl-[10px]">
        <label>
          <div className="label">{t("Nombre")}</div>
          <input
            type="text"
            className="text"
            placeholder={t("Mi cliente MCP")}
            maxLength={32}
            {...register(`extra.tools.${index}.label`, {
              required: true,
              maxLength: 40,
            })}
          />
          {taken && (
            <div className="text-destructive text-[12px] mt-1">
              {t("Otra herramienta ya tiene este nombre")}
            </div>
          )}
        </label>

        <label>
          <div className="label">{t("URL")}</div>
          <input
            type="url"
            className="text"
            placeholder="https://mcp.example.com/sse"
            {...register(`extra.tools.${index}.config.url`, {
              required: true,
            })}
          />
        </label>

        <label>
          <div className="label">
            {t("Token")} ({t("opcional")})
          </div>
          <input
            type="text"
            className="text"
            placeholder="Bearer sk-..."
            {...register(`extra.tools.${index}.config.headers.authorization`)}
          />
        </label>

        <div className="instructions">
          <p>
            {t("Se envían los siguientes encabezados HTTP con cada solicitud:")}
          </p>
          <ul>
            <li>
              <code>organization-id</code>
            </li>
            <li>
              <code>organization-address</code>
            </li>
            <li>
              <code>conversation-id</code>
            </li>
            <li>
              <code>agent-id</code>
            </li>
            <li>
              <code>contact-id</code>
            </li>
            <li>
              <code>contact-address</code>
            </li>
          </ul>
        </div>
      </SectionBody>
    </div>
  );
}

// HTTP Client Editor
function HTTPClientEditor({
  index,
  register,
  control,
  onDelete,
  onBack,
}: {
  index: number;
  register: UseFormRegister<ToolsForm>;
  control: Control<ToolsForm>;
  onDelete: () => void;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();

  const label =
    (useWatch({
      control,
      name: `extra.tools.${index}.label`,
    }) as string) || "";

  const taken = useLabelTaken(control, index);
  const isValid = !taken && label.trim() !== "";
  const isEmpty = label.trim() === "";

  // Allow back if valid OR if unchanged (empty) - empty tools get deleted
  const canGoBack = isValid || isEmpty;

  const handleBack = () => {
    if (isEmpty) {
      onDelete(); // Delete empty tool
    } else {
      onBack();
    }
  };

  return (
    <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
      <div className="header items-center truncate shrink-0">
        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px] disabled:opacity-30 disabled:hover:bg-transparent"
          title={
            canGoBack
              ? t("Volver")
              : t("Volver") + " - " + t("Completa los campos requeridos")
          }
          onClick={handleBack}
          disabled={!canGoBack}
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </button>
        <div className="text-[16px]">
          {label ? t("Editar cliente HTTP") : t("Agregar cliente HTTP")}
        </div>

        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted ml-auto"
          title={t("Eliminar")}
          onClick={onDelete}
        >
          <Trash2 className="w-[24px] h-[24px]" />
        </button>
      </div>

      <SectionBody className="gap-[24px] pl-[10px]">
        <label>
          <div className="label">{t("Nombre")}</div>
          <input
            type="text"
            className="text"
            placeholder={t("Mi cliente HTTP")}
            maxLength={32}
            {...register(`extra.tools.${index}.label`, {
              required: true,
              maxLength: 40,
            })}
          />
          {taken && (
            <div className="text-destructive text-[12px] mt-1">
              {t("Otra herramienta ya tiene este nombre")}
            </div>
          )}
        </label>

        <SelectField
          name={`extra.tools.${index}.config.methods`}
          control={control}
          label={t("Métodos")}
          multiple
          options={[
            { value: "GET", label: "GET" },
            { value: "POST", label: "POST" },
            { value: "PUT", label: "PUT" },
            { value: "PATCH", label: "PATCH" },
            { value: "DELETE", label: "DELETE" },
          ]}
        />

        <label>
          <div className="label">
            {t("URL")} ({t("opcional")})
          </div>
          <input
            type="url"
            className="text"
            placeholder="https://api.example.com/*"
            {...register(`extra.tools.${index}.config.url`)}
          />
        </label>
        <p>
          {t(
            "Si termina en /*, solo se permiten URLs que comiencen con esa base. De lo contrario, debe coincidir exactamente.",
          )}
        </p>

        <label>
          <div className="label">
            {t("Token")} ({t("opcional")})
          </div>
          <input
            type="text"
            className="text"
            placeholder="Bearer sk-..."
            {...register(`extra.tools.${index}.config.headers.authorization`)}
          />
        </label>

        <div className="instructions">
          <p>
            {t("Se envían los siguientes encabezados HTTP con cada solicitud:")}
          </p>
          <ul>
            <li>
              <code>organization-id</code>
            </li>
            <li>
              <code>organization-address</code>
            </li>
            <li>
              <code>conversation-id</code>
            </li>
            <li>
              <code>agent-id</code>
            </li>
            <li>
              <code>contact-id</code>
            </li>
            <li>
              <code>contact-address</code>
            </li>
          </ul>
        </div>
      </SectionBody>
    </div>
  );
}

// SQL Client Editor with driver-specific fields
function SQLClientEditor({
  index,
  register,
  control,
  setValue,
  onDelete,
  onBack,
}: {
  index: number;
  register: UseFormRegister<ToolsForm>;
  control: Control<ToolsForm>;
  setValue: UseFormSetValue<ToolsForm>;
  onDelete: () => void;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();

  const label =
    (useWatch({
      control,
      name: `extra.tools.${index}.label`,
    }) as string) || "";
  const driver =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.driver`,
    }) as string) || "libsql";
  const url =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.url`,
    }) as string) || "";
  const host =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.host`,
    }) as string) || "";

  // Validation depends on driver
  const isLibSQL = driver === "libsql";
  const taken = useLabelTaken(control, index);
  const isValid =
    !taken &&
    label.trim() !== "" &&
    (isLibSQL ? url.trim() !== "" : host.trim() !== "");
  const isEmpty =
    label.trim() === "" && (isLibSQL ? url.trim() === "" : host.trim() === "");

  // Allow back if valid OR if unchanged (empty) - empty tools get deleted
  const canGoBack = isValid || isEmpty;

  const handleDriverChange = (newDriver: string) => {
    setValue(
      `extra.tools.${index}.config.driver`,
      newDriver as SQLToolConfig["driver"],
      { shouldDirty: true },
    );
  };

  const handleBack = () => {
    if (isEmpty) {
      onDelete(); // Delete empty tool
    } else {
      onBack();
    }
  };

  return (
    <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
      <div className="header items-center truncate shrink-0">
        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px] disabled:opacity-30 disabled:hover:bg-transparent"
          title={
            canGoBack
              ? t("Volver")
              : t("Volver") + " - " + t("Completa los campos requeridos")
          }
          onClick={handleBack}
          disabled={!canGoBack}
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </button>
        <div className="text-[16px]">
          {label ? t("Editar cliente SQL") : t("Agregar cliente SQL")}
        </div>

        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted ml-auto"
          title={t("Eliminar")}
          onClick={onDelete}
        >
          <Trash2 className="w-[24px] h-[24px]" />
        </button>
      </div>

      <SectionBody className="gap-[24px] pl-[10px]">
        <label>
          <div className="label">{t("Nombre")}</div>
          <input
            type="text"
            className="text"
            placeholder={t("Mi base de datos")}
            maxLength={32}
            {...register(`extra.tools.${index}.label`, {
              required: true,
              maxLength: 40,
            })}
          />
          {taken && (
            <div className="text-destructive text-[12px] mt-1">
              {t("Otra herramienta ya tiene este nombre")}
            </div>
          )}
        </label>

        <SelectField
          label={t("Driver")}
          value={driver}
          onChange={handleDriverChange}
          options={[
            { value: "libsql", label: "LibSQL / Turso" },
            { value: "postgres", label: "PostgreSQL" },
            { value: "mysql", label: "MySQL" },
          ]}
          modalClassName="bottom-0"
        />

        {/* LibSQL-specific fields */}
        {isLibSQL && (
          <>
            <label>
              <div className="label">{t("URL")}</div>
              <input
                type="url"
                className="text"
                placeholder="libsql://your-database.turso.io"
                {...register(`extra.tools.${index}.config.url`, {
                  required: true,
                })}
              />
            </label>

            <label>
              <div className="label">
                {t("Token")} ({t("opcional")})
              </div>
              <input
                type="text"
                className="text"
                placeholder="eyJhbGciOiJFZ..."
                {...register(`extra.tools.${index}.config.token`)}
              />
            </label>
          </>
        )}

        {/* Postgres/MySQL-specific fields */}
        {!isLibSQL && (
          <>
            <label>
              <div className="label">{t("Host")}</div>
              <input
                type="text"
                className="text"
                placeholder="localhost"
                {...register(`extra.tools.${index}.config.host`, {
                  required: true,
                })}
              />
            </label>

            <label>
              <div className="label">
                {t("Puerto")} ({t("opcional")})
              </div>
              <input
                type="number"
                className="text"
                placeholder={driver === "postgres" ? "5432" : "3306"}
                {...register(`extra.tools.${index}.config.port`, {
                  valueAsNumber: true,
                })}
              />
            </label>

            <label>
              <div className="label">
                {t("Usuario")} ({t("opcional")})
              </div>
              <input
                type="text"
                className="text"
                placeholder={driver === "postgres" ? "postgres" : "root"}
                {...register(`extra.tools.${index}.config.user`)}
              />
            </label>

            <label>
              <div className="label">
                {t("Contraseña")} ({t("opcional")})
              </div>
              <input
                type="text"
                className="text"
                placeholder={t("Contraseña")}
                {...register(`extra.tools.${index}.config.password`)}
              />
            </label>

            <label>
              <div className="label">
                {t("Base de datos")} ({t("opcional")})
              </div>
              <input
                type="text"
                className="text"
                placeholder="mydb"
                {...register(`extra.tools.${index}.config.database`)}
              />
            </label>
          </>
        )}
      </SectionBody>
    </div>
  );
}
// Google MCP Client Editor
function GoogleMCPClientEditor({
  index,
  register,
  control,
  setValue,
  updateTool,
  onDelete,
  onBack,
}: {
  index: number;
  register: UseFormRegister<ToolsForm>;
  control: Control<ToolsForm>;
  setValue: UseFormSetValue<ToolsForm>;
  updateTool: (index: number, data: ToolConfig) => void;
  onDelete: () => void;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();

  const product = useWatch({
    control,
    name: `extra.tools.${index}.config.product`,
  }) as string;
  const label =
    (useWatch({
      control,
      name: `extra.tools.${index}.label`,
    }) as string) || "";
  const token =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.headers.authorization`,
    }) as string) || "";
  const email =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.email`,
    }) as string) || "";
  const files =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.files`,
    }) as string[]) || [];
  const allowedTools =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.allowed_tools`,
    }) as string[]) || [];

  // Keep a ref with fresh values that the callback can access
  const currentValuesRef = useRef({
    label,
    token,
    email,
    files,
    allowedTools,
    product,
  });
  currentValuesRef.current = {
    label,
    token,
    email,
    files,
    allowedTools,
    product,
  };

  const taken = useLabelTaken(control, index);
  const isValid = !taken && label.trim() !== "" && token.trim() !== "";
  const isEmpty = label.trim() === "" && token.trim() === "";

  // Allow back if valid OR if unchanged (empty) - empty tools get deleted
  const canGoBack = isValid || isEmpty;

  const handleBack = () => {
    if (isEmpty) {
      onDelete(); // Delete empty tool
    } else {
      onBack();
    }
  };

  const handleGetToken = () => {
    // Open popup
    // https://g.mcp.openbsp.dev/auth/google?products=calendar,sheets&callback=YOUR_CALLBACK_URL
    const callbackUrl = window.location.origin + "/oauth/callback";
    const authUrl = `https://g.mcp.openbsp.dev/auth/google?products=${product}&callback=${encodeURIComponent(callbackUrl)}`;

    // Calculate center position
    const width = 600;
    const height = 700;
    const left = window.screen.width / 2 - width / 2;
    const top = window.screen.height / 2 - height / 2;

    window.open(
      authUrl,
      "google_auth_popup",
      `width=${width},height=${height},top=${top},left=${left}`,
    );

    // Listen for message
    const handleMessage = (event: MessageEvent<OAuthCallbackMessage>) => {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === "oauth-callback" && event.data.apiKey) {
        // Build tool from fresh ref values (not stale closure data)
        const {
          label: freshLabel,
          email: freshEmail,
          files: freshFiles,
          allowedTools: freshAllowedTools,
          product: freshProduct,
        } = currentValuesRef.current;
        const newToken = `Bearer ${event.data.apiKey}`;
        const updatedTool: LocalMCPToolConfig = {
          provider: "local",
          type: "mcp",
          label: freshLabel,
          config: {
            url: event.data.url || "https://g.mcp.openbsp.dev/mcp",
            product: freshProduct as "calendar" | "sheets",
            allowed_tools: freshAllowedTools,
            email: event.data.email || freshEmail || undefined,
            files: event.data?.files
              ? typeof event.data.files === "string"
                ? event.data.files.split(",")
                : []
              : freshFiles,
            headers: {
              authorization: newToken,
            },
          },
        };
        updateTool(index, updatedTool);

        // Explicitly set the token field to force dirty state
        setValue(
          `extra.tools.${index}.config.headers.authorization`,
          newToken,
          { shouldDirty: true, shouldValidate: true, shouldTouch: true },
        );

        // Remove listener
        window.removeEventListener("message", handleMessage);
      }
    };

    window.addEventListener("message", handleMessage);
  };

  const allowedToolsOptions =
    product === "calendar"
      ? [
          { value: "list_calendars", label: t("Listar calendarios") },
          { value: "list_events", label: t("Listar eventos") },
          { value: "check_availability", label: t("Verificar disponibilidad") },
          { value: "create_event", label: t("Crear evento") },
          { value: "update_event", label: t("Actualizar evento") },
          { value: "delete_event", label: t("Eliminar evento") },
        ]
      : [
          {
            value: "list_authorized_files",
            label: t("Listar archivos autorizados"),
          },
          { value: "get_spreadsheet", label: t("Obtener hoja de cálculo") },
          { value: "get_sheet_schema", label: t("Obtener esquema de la hoja") },
          { value: "describe_sheet", label: t("Describir hoja") },
          { value: "search_rows", label: t("Buscar filas") },
          { value: "read_sheet", label: t("Leer hoja") },
          { value: "write_sheet", label: t("Escribir hoja") },
          { value: "append_rows", label: t("Agregar filas") },
          { value: "create_spreadsheet", label: t("Crear hoja de cálculo") },
          { value: "semantic_search", label: t("Búsqueda semántica") },
        ];

  return (
    <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
      <div className="header items-center truncate shrink-0">
        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px] disabled:opacity-30 disabled:hover:bg-transparent"
          title={
            canGoBack
              ? t("Volver")
              : t("Volver") + " - " + t("Completa los campos requeridos")
          }
          onClick={handleBack}
          disabled={!canGoBack}
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </button>
        <div className="text-[16px]">
          {product === "calendar" ? t("Google Calendar") : t("Google Sheets")}
        </div>

        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted ml-auto"
          title={t("Eliminar")}
          onClick={onDelete}
        >
          <Trash2 className="w-[24px] h-[24px]" />
        </button>
      </div>

      <SectionBody className="gap-[24px] pl-[10px]">
        <label>
          <div className="label">{t("Nombre")}</div>
          <input
            type="text"
            className="text"
            placeholder={
              product === "calendar"
                ? t("Mi calendario")
                : t("Mi hoja de cálculo")
            }
            maxLength={32}
            {...register(`extra.tools.${index}.label`, {
              required: true,
              maxLength: 40,
            })}
          />
          {taken && (
            <div className="text-destructive text-[12px] mt-1">
              {t("Otra herramienta ya tiene este nombre")}
            </div>
          )}
        </label>

        <p>
          {t(
            "Autoriza el acceso a tu cuenta de Google para que el agente pueda interactuar con",
          )}{" "}
          {product === "calendar"
            ? t("tu calendario")
            : t("tus hojas de cálculo")}
          .
        </p>

        <button
          type="button"
          className="secondary w-fit flex items-center gap-2"
          onClick={handleGetToken}
        >
          {token && <Check className="w-4 h-4" />}
          {token ? email || t("Autorizado") : t("Autorizar")}
        </button>

        {/* Hidden input to register field for setValue to work */}
        <input
          type="hidden"
          {...register(`extra.tools.${index}.config.headers.authorization`, {
            required: true,
          })}
        />

        {product === "sheets" && files.length > 0 && (
          <div>
            <div className="label mb-2">{t("Archivos compartidos")}</div>
            <div className="flex flex-wrap gap-2">
              {files.map((file, i) => (
                <div
                  key={i}
                  className="bg-muted px-3 py-1 rounded-full text-sm text-foreground flex items-center gap-2"
                >
                  <FileSpreadsheet className="w-4 h-4 text-muted-foreground" />
                  {file}
                </div>
              ))}
            </div>
          </div>
        )}

        <SelectField
          name={`extra.tools.${index}.config.allowed_tools`}
          control={control}
          label={t("Herramientas permitidas")}
          multiple
          options={allowedToolsOptions}
          placeholder={t("Ninguna")}
          modalClassName="bottom-0"
        />
      </SectionBody>
    </div>
  );
}

// OpenBSP MCP Client Editor
function OpenBSPMCPClientEditor({
  index,
  register,
  control,
  setValue,
  onDelete,
  onBack,
}: {
  index: number;
  register: UseFormRegister<ToolsForm>;
  control: Control<ToolsForm>;
  setValue: UseFormSetValue<ToolsForm>;
  onDelete: () => void;
  onBack: () => void;
}) {
  const { translate: t } = useTranslation();

  const { data: currentAgent } = useCurrentAgent();
  const isOwner = currentAgent?.role === "owner";

  const { data: apiKeys } = useApiKeys();
  const { mutateAsync: createApiKey } = useCreateApiKey();
  const [autoAuthDone, setAutoAuthDone] = useState(false);

  const label =
    (useWatch({
      control,
      name: `extra.tools.${index}.label`,
    }) as string) || "";
  const token =
    (useWatch({
      control,
      name: `extra.tools.${index}.config.headers.authorization`,
    }) as string) || "";

  // Auto-auth for owners: find or create an "OpenBSP MCP" API key
  const hasToken = token.trim() !== "";
  useEffect(() => {
    if (!isOwner || autoAuthDone || hasToken || !apiKeys) return;

    const existing = apiKeys.find((k) => k.name === "OpenBSP MCP");
    void (
      existing
        ? readApiKey(existing.id)
        : createApiKey({ name: "OpenBSP MCP", role: "member" }).then(
            (newKey) => newKey.decrypted_vault?.key,
          )
    )
      .then((key) => {
        if (key) {
          setValue(
            `extra.tools.${index}.config.headers.authorization`,
            `Bearer ${key}`,
            { shouldDirty: true },
          );
        }
      })
      .catch(console.error)
      .finally(() => setAutoAuthDone(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, apiKeys, autoAuthDone, hasToken]);

  const taken = useLabelTaken(control, index);
  const isValid = !taken && label.trim() !== "" && hasToken;
  const isEmpty = label.trim() === "" && !hasToken;
  const canGoBack = isValid || isEmpty;

  const handleBack = () => {
    if (isEmpty) {
      onDelete();
    } else {
      onBack();
    }
  };

  const allowedToolsOptions = [
    { value: "list_conversations", label: t("Listar conversaciones") },
    { value: "fetch_conversation", label: t("Obtener conversación") },
    { value: "search_contacts", label: t("Buscar contactos") },
    { value: "list_accounts", label: t("Listar cuentas") },
    { value: "send_message", label: t("Enviar mensaje") },
    { value: "list_templates", label: t("Listar plantillas") },
    { value: "fetch_template", label: t("Obtener plantilla") },
    // Every service, not only WhatsApp: conversations by their id.
    { value: "status", label: t("Estado") },
    { value: "inbox", label: t("Bandeja de entrada") },
    { value: "reply", label: t("Responder") },
    { value: "connect", label: t("Conectar una cuenta") },
    { value: "query", label: t("Consultar la API") },
    { value: "change", label: t("Cambiar a través de la API") },
    { value: "api_reference", label: t("Referencia de la API") },
  ];

  return (
    <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
      <div className="header items-center truncate shrink-0">
        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px] disabled:opacity-30 disabled:hover:bg-transparent"
          title={
            canGoBack
              ? t("Volver")
              : t("Volver") + " - " + t("Completa los campos requeridos")
          }
          onClick={handleBack}
          disabled={!canGoBack}
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </button>
        <div className="text-[16px]">WhatsApp</div>

        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted ml-auto"
          title={t("Eliminar")}
          onClick={onDelete}
        >
          <Trash2 className="w-[24px] h-[24px]" />
        </button>
      </div>

      <SectionBody className="gap-[24px] pl-[10px]">
        <label>
          <div className="label">{t("Nombre")}</div>
          <input
            type="text"
            className="text"
            placeholder="Mis chats"
            maxLength={32}
            {...register(`extra.tools.${index}.label`, {
              required: true,
              maxLength: 32,
            })}
          />
          {taken && (
            <div className="text-destructive text-[12px] mt-1">
              {t("Otra herramienta ya tiene este nombre")}
            </div>
          )}
        </label>

        {isOwner ? (
          <div className="flex items-center gap-[8px] text-[14px]">
            {hasToken ? (
              <>
                <Check className="w-[16px] h-[16px] text-primary" />
                <span className="text-muted-foreground">
                  {t("Autenticación configurada automáticamente")}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">
                {t("Configurando autenticación...")}
              </span>
            )}
          </div>
        ) : (
          <label>
            <div className="label">{t("Token")}</div>
            <input
              type="text"
              className="text"
              placeholder="Bearer sk_..."
              {...register(
                `extra.tools.${index}.config.headers.authorization`,
                { required: true },
              )}
            />
            <p className="text-muted-foreground text-[14px] mt-[4px]">
              {t("Obtén una API key en Configuración > API Keys")}
            </p>
          </label>
        )}

        {/* Hidden input for owner auth */}
        {isOwner && (
          <input
            type="hidden"
            {...register(`extra.tools.${index}.config.headers.authorization`, {
              required: true,
            })}
          />
        )}

        <SelectField
          name={`extra.tools.${index}.config.allowed_tools`}
          control={control}
          label={t("Herramientas permitidas")}
          multiple
          options={allowedToolsOptions}
          placeholder={t("Ninguna")}
          modalClassName="bottom-0"
        />
      </SectionBody>
    </div>
  );
}

// New Tool Selection View
function NewToolSelection({
  onBack,
  onAddMCP,
  onAddHTTP,
  onAddSQL,
  onAddGoogle,
  onAddOpenBSP,
}: {
  onBack: () => void;
  onAddMCP: () => void;
  onAddHTTP: () => void;
  onAddSQL: () => void;
  onAddGoogle: (product: "calendar" | "sheets") => void;
  onAddOpenBSP: () => void;
}) {
  const { translate: t } = useTranslation();

  return (
    <div className="absolute inset-0 bottom-[80px] z-50 bg-background flex flex-col">
      <div className="header items-center truncate shrink-0">
        <button
          type="button"
          className="p-[8px] rounded-full hover:bg-muted mr-[8px] ml-[-8px]"
          title={t("Volver")}
          onClick={onBack}
        >
          <ArrowLeft className="w-[24px] h-[24px]" />
        </button>
        <div className="text-[16px]">{t("Agregar herramienta")}</div>
      </div>

      <SectionBody>
        <SectionItem
          title="WhatsApp"
          description={t("Gestionar conversaciones de WhatsApp")}
          aside={
            <div className="p-[8px] bg-muted rounded-full">
              <MessageSquare className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={onAddOpenBSP}
        />
        <SectionItem
          title={t("Cliente MCP")}
          description={t("Conectar servidor MCP externo")}
          aside={
            <div className="p-[8px] bg-muted rounded-full">
              <Server className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={onAddMCP}
        />
        <SectionItem
          title={t("Cliente HTTP")}
          description={t("Realizar peticiones HTTP")}
          aside={
            <div className="p-[8px] bg-muted rounded-full">
              <Globe className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={onAddHTTP}
        />
        <SectionItem
          title={t("Cliente SQL")}
          description={t("Consultar base de datos")}
          aside={
            <div className="p-[8px] bg-muted rounded-full">
              <Database className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={onAddSQL}
        />
        <SectionItem
          title={t("Google Calendar")}
          description={t("Gestionar eventos y calendarios")}
          aside={
            <div className="p-[8px] bg-muted rounded-full">
              <Calendar className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={() => onAddGoogle("calendar")}
        />
        <SectionItem
          title={t("Google Sheets")}
          description={t("Leer y escribir hojas de cálculo")}
          aside={
            <div className="p-[8px] bg-muted rounded-full">
              <FileSpreadsheet className="w-[24px] h-[24px] text-muted-foreground" />
            </div>
          }
          onClick={() => onAddGoogle("sheets")}
        />
      </SectionBody>
    </div>
  );
}
