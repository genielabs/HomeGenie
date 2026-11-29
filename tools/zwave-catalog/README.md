# Z-Wave device catalog

Every HomeGenie build generates `data/mig/zwave/p1db.xml` from the checked-in Pepper1 archive in `docs/data/zwave`. MSBuild copies it to both the build and publish output, including on a clean build without network access to the catalog. The 820 readable device records in the current archive keep their original order, attributes and localized text. The archive contains one malformed record which MIG also skips.

To generate the optional extended **custom** catalog, run from the HomeGenie checkout with Python 3.12:

```sh
python -m pip install pyjson5==2.0.0
python tools/zwave-catalog/test_catalog.py
python tools/zwave-catalog/catalog.py --output /tmp/p1db_custom.xml --report /tmp/zwave-catalog.json
```

The generator verifies the npm tarball against `source.json`. For an offline build, pass a downloaded tarball with `--package`. The shipped XML starts with the curated HomeGenie records. Generated records identify devices absent from both legacy catalogs by manufacturer, product type and product ID. Only unconditional root association groups and whole writable byte parameters with representable ranges or enumerations are exported. Controls must agree across profiles for the same identifier and be valid across firmware. The JSON report lists coverage, skipped legacy records, omitted controls and hashes of the imported records.

The **Update Z-Wave device catalog** workflow runs weekly or on demand. It produces a trial XML and compares the latest stable upstream package against the approved pin. A version update proposes a pull request. GitHub Actions needs permission to create pull requests in the repository for this step.

For tag builds, set the repository Actions variable `HG_EXTENDED_ZWAVE_CATALOG` to `true` to package the extended catalog. Enable it when the bundled YoT includes support for devices with partial metadata. The workflow assembles the XML in the runner's checkout before publishing. The runtime never needs npm or Python.

Imported device descriptions come from [Z-Wave JS](https://github.com/zwave-js/zwave-js) under the MIT license. Its notice is included next to the release XML.
