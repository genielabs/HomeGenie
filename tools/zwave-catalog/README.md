# Z-Wave device catalog

Every HomeGenie build generates `data/mig/zwave/p1db.xml` from the checked-in Pepper1 archive in `docs/data/zwave`. MSBuild copies it to both the build and publish output, including on a clean build without network access to the catalog. The 820 readable device records in the current archive keep their original order, attributes and localized text. The archive contains one malformed record which MIG also skips.

To generate the extended **custom** catalog locally, run from the HomeGenie checkout with Python 3.12:

```sh
python -m pip install pyjson5==2.0.0
python tools/zwave-catalog/test_catalog.py
python tools/zwave-catalog/catalog.py --output /tmp/p1db_custom.xml --report /tmp/zwave-catalog.json
```

The generator verifies the npm tarball against `source.json`. For an offline build, pass a downloaded tarball with `--package`. The shipped XML starts with the curated HomeGenie records. Generated records identify devices absent from both legacy catalogs by manufacturer, product type and product ID. The generator exports unconditional root association groups and writable whole parameters. Single-byte ranges and enumerations use the existing Pepper1 controls. Numeric ranges with named presets or disjoint intervals use the YoT allowedranges editor, preserving the valid intervals, units, and one- or two-byte size. Controls must agree across profiles for the same identifier and be valid across firmware. The JSON report lists coverage, skipped legacy records, omitted controls and hashes of the imported records.

The **Update Z-Wave device catalog** workflow runs weekly or on demand. It produces a trial XML and compares the latest stable upstream package against the approved pin. A version update proposes a pull request. GitHub Actions needs permission to create pull requests in the repository for this step.

Every tagged release builds the extended catalog from the pinned Z-Wave JS package. Before publication, the workflow checks the Pepper1 catalog in every release ZIP and compares the packaged `p1db_custom.xml` byte for byte with the generated file. A missing or mismatched catalog fails the release. Installed systems can use both catalogs offline.

Imported device descriptions come from [Z-Wave JS](https://github.com/zwave-js/zwave-js) under the MIT license. Its notice is included next to the release XML.
