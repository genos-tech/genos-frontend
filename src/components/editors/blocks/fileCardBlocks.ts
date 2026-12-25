/**
 * The file and picture blocks of every Genos editor (MIP-3888): a file block shows its name,
 * size and a download, and a picture block whose file no browser draws is that same card. Plain
 * DOM, no React: the headless schema (Markdown, Yjs) builds from these too.
 */
import { defaultBlockSpecs } from "@blocknote/core";

import { formatSize } from "../../../features/channel/components/messageAttachmentsHelpers";
import { getMessages } from "../../../i18n";
import { downloadFile } from "../../../utils/downloadUtils";
import {
    DRAWABLE_IMAGE_TYPES,
    isUndrawableImage,
    mayFailToDraw,
} from "../../../utils/drawableImage";
import { fetchFileSize } from "../../../utils/fileSize";
import { isSizePlaceholder } from "../../../utils/imageSize";
import { DOWNLOAD_ICON_SVG } from "../../messageBody/downloadIcon";

/* eslint-disable @typescript-eslint/no-explicit-any -- BlockNote's render signature */
type Render = (this: any, block: any, editor: any) => any;

/** Puts the size and the download button after the file's name. */
const addFacts = (root: HTMLElement, url: string, name: string) => {
    const row = root.querySelector<HTMLElement>(".bn-file-name-with-icon");
    if (!row || !url) return;
    const size = row.appendChild(document.createElement("span"));
    size.className = "gp-file-size";
    size.dir = "ltr";
    void fetchFileSize(url).then((bytes) => {
        if (bytes != null) size.textContent = formatSize(bytes);
    });
    const button = row.appendChild(document.createElement("button"));
    button.type = "button";
    button.className = "gp-file-download";
    button.contentEditable = "false";
    button.innerHTML = DOWNLOAD_ICON_SVG;
    const label = getMessages().common.actions.download;
    button.title = label;
    button.setAttribute("aria-label", name ? `${label}: ${name}` : label);
    // The click is the button's alone: it neither selects the block nor downloads twice.
    button.addEventListener("mousedown", (event) => event.stopPropagation());
    button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        void downloadFile(url, name || undefined);
    });
};

const fileRender = defaultBlockSpecs.file.implementation.render as unknown as Render;
const imageRender = defaultBlockSpecs.image.implementation.render as unknown as Render;

const renderFileCard: Render = function (block, editor) {
    const out = fileRender.call(this, block, editor);
    addFacts(out.dom as HTMLElement, block.props.url, block.props.name);
    return out;
};

/** The card in the place of a picture that did not load. The picture stays in the DOM, hidden:
 *  the editor's resize handles hang on it. */
const fallBackToCard = (renderer: any, img: HTMLImageElement, block: any, editor: any): void => {
    const media = img.closest<HTMLElement>(".bn-visual-media-wrapper");
    const box = media?.parentElement;
    if (!media || !box || box.querySelector(".bn-file-name-with-icon")) return;
    const card = renderFileCard.call(renderer, { ...block, type: "file" }, editor);
    const row = (card.dom as HTMLElement).querySelector(".bn-file-name-with-icon");
    if (!row) return;
    media.style.display = "none";
    box.style.width = "";
    box.insertBefore(row, media);
};

const renderPicture: Render = function (block, editor) {
    const { url, name } = block.props;
    if (url && isUndrawableImage(url, name)) {
        return renderFileCard.call(this, { ...block, type: "file" }, editor);
    }
    const out = imageRender.call(this, block, editor);
    if (url && mayFailToDraw(url, name)) {
        (out.dom as HTMLElement).addEventListener(
            "error",
            (event) => {
                const img = event.target as HTMLImageElement;
                const src = img.getAttribute("src");
                if (src && !isSizePlaceholder(src)) fallBackToCard(this, img, block, editor);
            },
            // A load error does not bubble.
            true
        );
    }
    return out;
};

export const fileCardBlockSpecs = () => ({
    file: {
        ...defaultBlockSpecs.file,
        implementation: {
            ...defaultBlockSpecs.file.implementation,
            render: renderFileCard,
        } as unknown as typeof defaultBlockSpecs.file.implementation,
    },
    image: {
        ...defaultBlockSpecs.image,
        implementation: {
            ...defaultBlockSpecs.image.implementation,
            meta: {
                ...defaultBlockSpecs.image.implementation.meta,
                fileBlockAccept: DRAWABLE_IMAGE_TYPES,
            },
            render: renderPicture,
        } as unknown as typeof defaultBlockSpecs.image.implementation,
    },
});
