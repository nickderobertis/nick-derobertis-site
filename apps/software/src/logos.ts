// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; only its type is read here.
import type { OptimizedImage } from "@site/design-system";
import logoBibtexGen from "./assets/optimized/logo-bibtex-gen";
import logoCapiqExcelDownloaderPy from "./assets/optimized/logo-capiq-excel-downloader-py";
import logoCryptocomparePy from "./assets/optimized/logo-cryptocompare-py";
import logoDatacode from "./assets/optimized/logo-datacode";
import logoDatastreamExcelDownloaderPy from "./assets/optimized/logo-datastream-excel-downloader-py";
import logoFinstmt from "./assets/optimized/logo-finstmt";
import logoGharchiveGithub from "./assets/optimized/logo-gharchive-github";
import logoMixins from "./assets/optimized/logo-mixins";
import logoObjcache from "./assets/optimized/logo-objcache";
import logoPdUtils from "./assets/optimized/logo-pd-utils";
import logoProcessfiles from "./assets/optimized/logo-processfiles";
import logoProjectreport from "./assets/optimized/logo-projectreport";
import logoPyEdgarApi from "./assets/optimized/logo-py-edgar-api";
import logoPyExcelDriver from "./assets/optimized/logo-py-excel-driver";
import logoPyexlatex from "./assets/optimized/logo-pyexlatex";
import logoPyfileconf from "./assets/optimized/logo-pyfileconf";
import logoRegtools from "./assets/optimized/logo-regtools";
import logoRepoSplitter from "./assets/optimized/logo-repo-splitter";
import logoSensitivity from "./assets/optimized/logo-sensitivity";
import logoSvelteAngularExample from "./assets/optimized/logo-svelte-angular-example";

/**
 * Every CV logo a card shows, keyed by the source its declared original in
 * `assets/images.json` records: a project's `logo_url`, or
 * `cv:<project name>:logo_base64` for a logo the CV carries inline. A card
 * therefore renders the remote's own derivative and never the URL or `data:`
 * image the CV names. `logo-originals.spec.ts` holds this map, the manifest
 * and the vendored CV data to one another.
 */
export const softwareLogos: Readonly<Record<string, OptimizedImage>> = {
  "https://nickderobertis.github.io/derobertis-project-logo/_images/datacode.svg":
    logoDatacode,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/pd_utils.svg":
    logoPdUtils,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/pyexlatex.svg":
    logoPyexlatex,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/regtools.svg":
    logoRegtools,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/pyfileconf.svg":
    logoPyfileconf,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/mixins.svg":
    logoMixins,
  "cv:datastream-excel-downloader-py:logo_base64":
    logoDatastreamExcelDownloaderPy,
  "cv:py-excel-driver:logo_base64": logoPyExcelDriver,
  "cv:capiq-excel-downloader-py:logo_base64": logoCapiqExcelDownloaderPy,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/processfiles.svg":
    logoProcessfiles,
  "cv:py-edgar-api:logo_base64": logoPyEdgarApi,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/projectreport.svg":
    logoProjectreport,
  "cv:cryptocompare-py:logo_base64": logoCryptocomparePy,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/repo_splitter.svg":
    logoRepoSplitter,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/finstmt.svg":
    logoFinstmt,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/bibtex_gen.svg":
    logoBibtexGen,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/objcache.svg":
    logoObjcache,
  "https://nickderobertis.github.io/derobertis-project-logo/_images/sensitivity.svg":
    logoSensitivity,
  "https://www.gharchive.org/assets/img/github.png": logoGharchiveGithub,
  "cv:svelte-angular-example:logo_base64": logoSvelteAngularExample,
};
