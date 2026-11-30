"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Chip,
  CloseButton,
  Input,
  Loader,
  Marker,
  Modal,
  ModalActions,
  ModalBody,
  ModalHeader,
  PhotoForm,
  RadioGroup,
  TextField,
  Upload,
  YearBadge,
  type UploadFile,
} from "@/components/ui";

const NAV = [
  { id: "loader", label: "Loader" },
  { id: "button", label: "Button" },
  { id: "chip", label: "Chip" },
  { id: "close", label: "Close" },
  { id: "fields", label: "Inputs" },
  { id: "radio", label: "Radio" },
  { id: "upload", label: "Upload" },
  { id: "modal", label: "Modal" },
  { id: "form", label: "Form" },
  { id: "marker", label: "Marker" },
  { id: "tokens", label: "Tokens" },
] as const;

const TAG_DEFAULT = ["Все теги", "дверь", "двор", "деталь", "окно", "фасад"];
const TAG_SECONDARY = [
  "Все теги",
  "Дверь",
  "Двор",
  "Деталь",
  "Интерьер",
  "Крыша",
  "Лестница",
  "Общий вид",
  "Окно",
  "Порог",
  "Фасад",
];

function Section({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 flex flex-col gap-4 border-b border-black/10 pb-10"
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-bbkv text-xl font-bold text-[#100f0e]">{title}</h2>
        {hint ? (
          <p className="max-w-2xl text-sm leading-normal text-[#73767d]">{hint}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function StateRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <span className="w-28 shrink-0 text-xs uppercase tracking-wide text-[#73767d]">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

function LogLine({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p
      role="status"
      className="rounded-[8px] bg-[#100f0e]/[0.06] px-3 py-2 text-sm text-[#515151]"
    >
      {text}
    </p>
  );
}

export default function UiKitPage() {
  const [chipBar, setChipBar] = useState<string[]>(["Все теги"]);
  const [chipForm, setChipForm] = useState<string[]>(["Все теги", "Окно"]);
  const [visibility, setVisibility] = useState("public");
  const [btnClicks, setBtnClicks] = useState(0);
  const [btnDisabled, setBtnDisabled] = useState(false);
  const [closeHits, setCloseHits] = useState(0);
  const [markerCount, setMarkerCount] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalVariant, setModalVariant] = useState<"simple" | "rich">("rich");
  const [formLog, setFormLog] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [files, setFiles] = useState<UploadFile[]>([
    { id: "1", name: "IMG_2721.jpg", kind: "jpg", status: "ready" },
    { id: "2", name: "IMG_2722.png", kind: "png", status: "ready" },
    { id: "3", name: "IMG_2723.png", kind: "png", status: "loading" },
  ]);
  const [caption, setCaption] = useState("");
  const [year, setYear] = useState("1910");
  const [body, setBody] = useState(
    "Какой-то интересный текст, который рассказывает об этой фотографии.",
  );

  const toggleBarChip = useCallback((label: string) => {
    if (label === "Все теги") {
      setChipBar(["Все теги"]);
      return;
    }
    setChipBar((prev) => {
      const withoutAll = prev.filter((t) => t !== "Все теги");
      if (withoutAll.includes(label)) {
        const next = withoutAll.filter((t) => t !== label);
        return next.length ? next : ["Все теги"];
      }
      return [...withoutAll, label];
    });
  }, []);

  const toggleFormChip = useCallback((label: string) => {
    if (label === "Все теги") {
      setChipForm(["Все теги"]);
      return;
    }
    setChipForm((prev) => {
      const withoutAll = prev.filter((t) => t !== "Все теги");
      if (withoutAll.includes(label)) {
        const next = withoutAll.filter((t) => t !== label);
        return next.length ? next : ["Все теги"];
      }
      return [...withoutAll, label];
    });
  }, []);

  const simulateUploadLoad = () => {
    const id = `load-${Date.now()}`;
    setUploadError(null);
    setFiles((prev) => [
      ...prev,
      { id, name: "uploading.png", kind: "png", status: "loading" },
    ]);
    window.setTimeout(() => {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === id ? { ...f, name: "IMG_ready.png", status: "ready" } : f,
        ),
      );
    }, 2200);
  };

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  return (
    <main className="font-bbkv min-h-screen bg-[#fdf8f0] text-[#100f0e]">
      <div className="mx-auto flex max-w-5xl flex-col gap-10 px-5 py-10 sm:px-8">
        <header className="flex flex-col gap-3">
          <p className="text-sm text-[#73767d]">
            Figma UI-KIT · node 43:4657 · interactive vitrine
          </p>
          <h1 className="text-3xl font-bold sm:text-4xl">Belgorod UI kit</h1>
          <p className="max-w-2xl text-[#515151]">
            Try every primitive: hover / focus / press buttons, multi-select
            chips, open the modal, upload files, watch the loader motion. Map
            chrome (header / tag bar) stays in a separate PR.
          </p>
        </header>

        <nav
          aria-label="Component sections"
          className="sticky top-0 z-20 -mx-5 flex gap-2 overflow-x-auto border-b border-black/10 bg-[#fdf8f0]/95 px-5 py-3 backdrop-blur sm:-mx-8 sm:px-8"
        >
          {NAV.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className="shrink-0 rounded-[8px] bg-white px-3 py-1.5 text-sm text-[#515151] shadow-sm transition hover:bg-[#100f0e] hover:text-[#fdf8f0]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <Section
          id="loader"
          title="Loader"
          hint="Highest-care motion from Figma 33:1918 — eight radial spokes with staggered opacity (1s trail)."
        >
          <div className="flex flex-wrap items-end gap-10 rounded-[12px] bg-white p-6 shadow-popup">
            <div className="flex flex-col items-center gap-2">
              <Loader size={12} className="text-[#100f0e]" />
              <span className="text-xs text-[#73767d]">12px</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Loader size={24} className="text-[#100f0e]" />
              <span className="text-xs text-[#73767d]">24px</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Loader size={48} className="text-[#100f0e]" />
              <span className="text-xs text-[#73767d]">48px</span>
            </div>
            <div className="flex flex-col items-center gap-2 rounded-[12px] bg-[#100f0e] p-4">
              <Loader size={32} className="text-[#fdf8f0]" />
              <span className="text-xs text-[#c9c9c9]">on ink</span>
            </div>
          </div>
        </Section>

        <Section
          id="button"
          title="Button"
          hint="primary / secondary × m / L. Hover, press, and Tab-focus (blue ring) are live CSS states."
        >
          <div className="flex flex-col gap-4 rounded-[12px] bg-white p-6 shadow-popup">
            <StateRow label="size m">
              <Button
                variant="primary"
                size="m"
                disabled={btnDisabled}
                onClick={() => setBtnClicks((n) => n + 1)}
              >
                Почитать о проекте
              </Button>
              <Button
                variant="secondary"
                size="m"
                disabled={btnDisabled}
                onClick={() => setBtnClicks((n) => n + 1)}
              >
                Почитать о проекте
              </Button>
            </StateRow>
            <StateRow label="size L">
              <Button
                variant="primary"
                size="L"
                disabled={btnDisabled}
                onClick={() => setBtnClicks((n) => n + 1)}
              >
                Почитать о проекте
              </Button>
              <Button
                variant="secondary"
                size="L"
                disabled={btnDisabled}
                onClick={() => setBtnClicks((n) => n + 1)}
              >
                Почитать о проекте
              </Button>
            </StateRow>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                size="m"
                onClick={() => setBtnDisabled((v) => !v)}
              >
                {btnDisabled ? "Enable buttons" : "Disable buttons"}
              </Button>
              <LogLine text={`Clicks: ${btnClicks}`} />
            </div>
          </div>
        </Section>

        <Section
          id="chip"
          title="Chip"
          hint="Default style (map bar — transparent idle) and secondary (form/popup — grey idle). Multi-select; «Все теги» clears."
        >
          <div className="flex flex-col gap-4">
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-[#73767d]">
                style=default
              </p>
              <div className="flex flex-wrap gap-1 rounded-[12px] bg-white p-2.5 shadow-popup">
                {TAG_DEFAULT.map((label) => (
                  <Chip
                    key={label}
                    active={chipBar.includes(label)}
                    onClick={() => toggleBarChip(label)}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
              <LogLine text={`Selected: ${chipBar.join(", ")}`} />
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-[#73767d]">
                style=secondary
              </p>
              <div className="flex flex-wrap gap-1">
                {TAG_SECONDARY.map((label) => (
                  <Chip
                    key={label}
                    chipStyle="secondary"
                    active={chipForm.includes(label)}
                    onClick={() => toggleFormChip(label)}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
              <LogLine text={`Selected: ${chipForm.join(", ")}`} />
            </div>
          </div>
        </Section>

        <Section
          id="close"
          title="CloseButton"
          hint="filled / ghost; 32px and 12px. Click to count."
        >
          <div className="flex flex-wrap items-center gap-6 rounded-[12px] bg-white p-6 shadow-popup">
            <CloseButton
              variant="filled"
              onClick={() => setCloseHits((n) => n + 1)}
            />
            <CloseButton
              variant="ghost"
              onClick={() => setCloseHits((n) => n + 1)}
            />
            <div className="flex items-center gap-2 rounded-[8px] border border-[#979797] px-3 py-2">
              <span className="text-sm">file row</span>
              <CloseButton
                size={12}
                variant="ghost"
                onClick={() => setCloseHits((n) => n + 1)}
              />
            </div>
            <LogLine text={`Close clicks: ${closeHits}`} />
          </div>
        </Section>

        <Section
          id="fields"
          title="Input / TextField"
          hint="Narrow year field + full input + multiline Text-field. Borders darken on hover/focus."
        >
          <div className="flex flex-col gap-4 rounded-[12px] bg-white p-6 shadow-popup">
            <label className="flex max-w-xs flex-col gap-1 text-sm">
              Год
              <Input
                narrow
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="1910"
              />
            </label>
            <label className="flex max-w-md flex-col gap-1 text-sm">
              Подпись
              <Input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Короткий заголовок"
              />
            </label>
            <label className="flex max-w-lg flex-col gap-1 text-sm">
              Описание
              <TextField
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={300}
              />
            </label>
            <LogLine
              text={`year=${year || "∅"} · caption=${caption || "∅"} · ${body.length}/300`}
            />
          </div>
        </Section>

        <Section id="radio" title="Radio / RadioGroup">
          <div className="rounded-[12px] bg-white p-6 shadow-popup">
            <RadioGroup
              name="demo-vis"
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: "public", label: "Публичное" },
                { value: "team", label: "Только для своих" },
              ]}
            />
            <div className="mt-3">
              <LogLine
                text={
                  visibility === "public"
                    ? "Visibility: публичное"
                    : "Visibility: только для своих"
                }
              />
            </div>
          </div>
        </Section>

        <Section
          id="upload"
          title="Upload"
          hint="Dropzone, file rows (jpg/png), remove, loading spinner, error hint."
        >
          <div className="flex flex-col gap-3 rounded-[12px] bg-white p-6 shadow-popup">
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="m" onClick={simulateUploadLoad}>
                Simulate loading file
              </Button>
              <Button
                variant="secondary"
                size="m"
                onClick={() =>
                  setUploadError((e) =>
                    e ? null : ".mov не поддерживается",
                  )
                }
              >
                {uploadError ? "Clear error" : "Show error state"}
              </Button>
              <Button
                variant="secondary"
                size="m"
                onClick={() => {
                  setFiles([]);
                  setUploadError(null);
                }}
              >
                Reset list
              </Button>
            </div>
            <Upload
              files={uploadError ? [] : files}
              error={uploadError}
              onRemove={(id) => setFiles((f) => f.filter((x) => x.id !== id))}
              onFilesSelected={(picked) => {
                const bad = picked.find(
                  (f) =>
                    !/\.(jpe?g|png)$/i.test(f.name) &&
                    !["image/jpeg", "image/png"].includes(f.type),
                );
                if (bad) {
                  setUploadError(
                    `.${bad.name.split(".").pop()} не поддерживается`,
                  );
                  return;
                }
                setUploadError(null);
                setFiles((prev) => [
                  ...prev,
                  ...picked.map((p, i) => ({
                    id: `new-${Date.now()}-${i}`,
                    name: p.name,
                    kind: p.name.toLowerCase().endsWith(".png")
                      ? ("png" as const)
                      : ("jpg" as const),
                    status: "ready" as const,
                  })),
                ]);
              }}
            />
          </div>
        </Section>

        <Section
          id="modal"
          title="Modal / popup"
          hint="Shadow-popup card. Open / close overlay; switch simple vs rich (media + YearBadge)."
        >
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="m"
              onClick={() => {
                setModalVariant("rich");
                setModalOpen(true);
              }}
            >
              Open rich modal
            </Button>
            <Button
              variant="secondary"
              size="m"
              onClick={() => {
                setModalVariant("simple");
                setModalOpen(true);
              }}
            >
              Open simple modal
            </Button>
          </div>

          <div className="rounded-xl bg-[#2a2a2a] p-6 sm:p-8">
            <p className="mb-4 text-sm text-[#c9c9c9]">
              Static preview (always visible). Use buttons above for overlay
              open/close.
            </p>
            <Modal className="mx-auto">
              <ModalHeader
                subtitle="улица Попова, 14 · 50.602050, 36.591394"
                title={
                  <>
                    Городская детская больница.
                    <br />
                    Детская городская поликлиника № 1
                  </>
                }
              />
              <ModalActions
                primaryLabel="Добавить фото"
                secondaryLabel="Дополнить или поправить"
              />
            </Modal>
          </div>

          {modalOpen ? (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
              role="presentation"
              onClick={() => setModalOpen(false)}
            >
              <div
                role="presentation"
                className="max-h-[90vh] w-full max-w-[500px] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <Modal>
                  {modalVariant === "rich" ? (
                    <div className="relative h-[200px] w-full overflow-hidden rounded-t-[12px] bg-gradient-to-br from-[#8a7a65] to-[#3d3428]">
                      <YearBadge
                        year={1910}
                        className="absolute left-3 top-3"
                      />
                      <CloseButton
                        className="absolute right-3 top-3"
                        onClick={() => setModalOpen(false)}
                      />
                    </div>
                  ) : null}
                  <ModalHeader
                    subtitle="улица Попова, 14 · 50.602050, 36.591394"
                    title={
                      <>
                        Городская детская больница.
                        <br />
                        Детская городская поликлиника № 1
                      </>
                    }
                    onClose={
                      modalVariant === "simple"
                        ? () => setModalOpen(false)
                        : undefined
                    }
                  />
                  {modalVariant === "rich" ? (
                    <ModalBody
                      description="Архитектурный стиль, который расцвёл на рубеже XIX и XX веков в странах Скандинавии и в Санкт-Петербурге."
                      tags={[
                        "Дверь",
                        "Двор",
                        "Деталь",
                        "Интерьер",
                        "Крыша",
                        "Фасад",
                      ]}
                    />
                  ) : null}
                  <ModalActions
                    primaryLabel="Добавить фото"
                    secondaryLabel={
                      modalVariant === "rich"
                        ? "Дополнить или поправить"
                        : undefined
                    }
                    onPrimary={() => setModalOpen(false)}
                    onSecondary={() => setModalOpen(false)}
                  />
                </Modal>
              </div>
            </div>
          ) : null}
        </Section>

        <Section
          id="form"
          title="Photo form"
          hint="Composed Форма: description, year, upload, tags, visibility. Submit logs values."
        >
          <div className="rounded-[12px] bg-white py-2 shadow-popup">
            <PhotoForm
              onSubmit={(values, formFiles) => {
                setFormLog(
                  `Submitted · year=${values.year || "—"} · tags=${values.tags.join(", ")} · visibility=${values.visibility} · files=${formFiles.length}`,
                );
              }}
            />
            <div className="px-6 pb-4">
              <LogLine text={formLog} />
            </div>
          </div>
        </Section>

        <Section
          id="marker"
          title="Marker"
          hint="Count pin (24:981) + photo thumbnail / selected (Guest Map 33:3144)."
        >
          <div className="flex flex-wrap items-center gap-6 rounded-[12px] bg-[#2a2a2a] p-8">
            <button
              type="button"
              className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[rgba(27,113,242,0.5)]"
              onClick={() => setMarkerCount((n) => (n >= 9 ? 1 : n + 1))}
              aria-label="Increment marker count"
            >
              <Marker count={markerCount} />
            </button>
            <Marker count={3} size={28} />
            <Marker count={12} size={40} />
            <Marker
              src="/ui-kit/marker-sample.png"
              alt="Пример"
            />
            <Marker
              src="/ui-kit/marker-sample.png"
              selected
              alt="Выбрано"
            />
            <LogLine text={`Active marker count: ${markerCount}`} />
          </div>
        </Section>

        <Section
          id="tokens"
          title="Tokens"
          hint="BBKV Sans VF, cream/ink palette, Shadow-popup."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[12px] bg-white p-5 shadow-popup">
              <p className="text-sm text-[#73767d]">shadow-popup</p>
              <p className="mt-2 text-lg font-bold">Elevated card</p>
              <p className="text-sm text-[#515151]">
                Multi-layer drop shadow from Figma effect style.
              </p>
            </div>
            <div className="flex flex-col gap-2 rounded-[12px] bg-white p-5 shadow-popup">
              <div className="flex h-10 items-center rounded-[8px] bg-[#100f0e] px-3 text-sm text-[#fdf8f0]">
                ink #100f0e
              </div>
              <div className="flex h-10 items-center rounded-[8px] bg-[#fdf8f0] px-3 text-sm ring-1 ring-black/10">
                cream #fdf8f0
              </div>
              <div className="flex h-10 items-center rounded-[8px] bg-[#c9c9c9] px-3 text-sm text-[#515151]">
                secondary #c9c9c9
              </div>
              <div className="flex h-10 items-center rounded-[8px] bg-[#dbdbdb] px-3 text-sm">
                chip #dbdbdb
              </div>
            </div>
          </div>
        </Section>
      </div>
    </main>
  );
}
