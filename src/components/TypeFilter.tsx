import { Dropdown } from "antd";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { chipClass } from "@/components/AccountFilter";
import {
  CHAT_TYPE_ICONS,
  type ChatType,
  chatTypeLabel,
} from "@/utils/chatTypes";

/** The chip that picks one of the types of chat the list has, or all. */
export default function TypeFilter({
  types,
  type,
  onChange,
}: {
  types: ChatType[];
  type: ChatType | null;
  onChange: (type: ChatType | null) => void;
}) {
  const { translate: t } = useTranslation();

  const label = (type: ChatType) => {
    const Icon = CHAT_TYPE_ICONS[type];
    return (
      <span className="flex items-center gap-[8px]">
        <Icon className="w-[14px] h-[14px]" />
        {chatTypeLabel(type, t)}
      </span>
    );
  };

  return (
    <Dropdown
      trigger={["click"]}
      menu={{
        selectable: true,
        selectedKeys: [type ?? "all"],
        onClick: ({ key }) =>
          onChange(key === "all" ? null : (key as ChatType)),
        items: [
          { key: "all", label: t("Todos los tipos") },
          ...types.map((type) => ({ key: type, label: label(type) })),
        ],
      }}
    >
      <button className={chipClass(!!type)}>
        {type ? label(type) : t("Tipos")}
        <ChevronDown className="w-[14px] h-[14px] text-muted-foreground" />
      </button>
    </Dropdown>
  );
}
