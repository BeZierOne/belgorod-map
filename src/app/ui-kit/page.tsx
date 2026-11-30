"use client";

import { useState } from "react";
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

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-b border-black/10 pb-10">
      <h2 className="font-bbkv text-xl font-bold text-[#100f0e]">{title}</h2>
      {children}
    </section>
  );
}

export default function UiKitPage() {
  const [chipActive, setChipActive] = useState("Все теги");
  const [visibility, setVisibility] = useState("public");
  const [files, setFiles] = useState<UploadFile[]>([
    { id: "1", name: "IMG_2721.jpg", kind: "jpg", status: "ready" },
    { id: "2", name: "IMG_2722.png", kind: "png", status: "ready" },
    { id: "3", name: "IMG_2723.png", kind: "png", status: "loading" },
  ]);

  return (
    <main className="font-bbkv min-h-screen bg-[#fdf8f0] px-8 py-10 text-[#100f0e]">
      <div className="mx-auto flex max-w-5xl flex-col gap-10">
        <header className="flex flex-col gap-2">
          <p className="text-sm text-[#73767d]">
            Figma UI-KIT · node 43:4657 · demo only
          </p>
          <h1 className="text-3xl font-bold">Belgorod UI kit</h1>
          <p className="max-w-2xl text-[#515151]">
            Reusable primitives from the component board. Not wired into the map
            chrome (header / tag bar lives in a separate PR).
          </p>
        </header>

        <Section title="Loader (priority)">
          <div className="flex items-center gap-8">
            <Loader size={12} className="text-[#100f0e]" />
            <Loader size={24} className="text-[#100f0e]" />
            <Loader size={48} className="text-[#100f0e]" />
            <span className="text-sm text-[#73767d]">
              8-spoke opacity trail · Figma 33:1918 motion
            </span>
          </div>
        </Section>

        <Section title="Button">
          <div className="flex flex-wrap items-end gap-3">
            <Button variant="primary" size="m">
              Почитать о проекте
            </Button>
            <Button variant="secondary" size="m">
              Почитать о проекте
            </Button>
            <Button variant="primary" size="L">
              Почитать о проекте
            </Button>
            <Button variant="secondary" size="L">
              Почитать о проекте
            </Button>
          </div>
        </Section>

        <Section title="Chip">
          <div className="flex flex-wrap gap-2 rounded-[12px] bg-white p-2.5">
            {["Все теги", "дверь", "двор", "окно"].map((label) => (
              <Chip
                key={label}
                active={chipActive === label}
                onClick={() => setChipActive(label)}
              >
                {label}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {["Дверь", "Двор", "Окно"].map((label) => (
              <Chip key={label} chipStyle="secondary" active={label === "Окно"}>
                {label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="CloseButton">
          <div className="flex items-center gap-4">
            <CloseButton variant="filled" />
            <CloseButton variant="ghost" />
            <CloseButton size={12} variant="ghost" />
          </div>
        </Section>

        <Section title="Input / TextField">
          <div className="flex flex-wrap items-start gap-6">
            <Input narrow placeholder="1910" defaultValue="1910" />
            <Input className="max-w-xs" placeholder="Подпись" />
            <TextField
              className="max-w-sm"
              defaultValue="Какой-то интересный текст, который рассказывает об этой фотографии."
            />
          </div>
        </Section>

        <Section title="Radio">
          <RadioGroup
            name="demo-vis"
            value={visibility}
            onChange={setVisibility}
            options={[
              { value: "public", label: "Публичное" },
              { value: "team", label: "Только для своих" },
            ]}
          />
        </Section>

        <Section title="Upload">
          <Upload
            files={files}
            onRemove={(id) => setFiles((f) => f.filter((x) => x.id !== id))}
            onFilesSelected={(picked) =>
              setFiles((prev) => [
                ...prev,
                ...picked.map((p, i) => ({
                  id: `new-${i}-${p.name}`,
                  name: p.name,
                  kind: p.name.toLowerCase().endsWith(".png")
                    ? ("png" as const)
                    : ("jpg" as const),
                  status: "ready" as const,
                })),
              ])
            }
          />
        </Section>

        <Section title="Modal / popup + Shadow-popup">
          <div className="rounded-xl bg-[#2a2a2a] p-8">
            <Modal>
              <div className="relative w-full">
                <div className="relative h-[180px] w-full overflow-hidden rounded-t-[12px] bg-[#cfcfcf]">
                  <YearBadge year={1910} className="absolute left-3 top-3" />
                  <CloseButton className="absolute right-3 top-3" />
                </div>
              </div>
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
              <ModalBody
                description="Архитектурный стиль, который расцвёл на рубеже XIX и XX веков."
                tags={["Дверь", "Двор", "Фасад"]}
              />
              <ModalActions
                primaryLabel="Добавить фото"
                secondaryLabel="Дополнить или поправить"
              />
            </Modal>
          </div>
        </Section>

        <Section title="Form">
          <div className="rounded-[12px] bg-white p-2 shadow-popup">
            <PhotoForm />
          </div>
        </Section>

        <Section title="Marker">
          <div className="flex items-center gap-4">
            <Marker count={1} />
            <Marker count={3} size={28} />
          </div>
        </Section>
      </div>
    </main>
  );
}
