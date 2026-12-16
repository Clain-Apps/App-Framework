# Responsibilities

Who owns a change is defined in [`PROJECT-DEFINITION.md`](PROJECT-DEFINITION.md). This page is the boundary to apply before adding a module.

## App-Framework

Recurring solutions with a stable contract live here: the three packages, Cursor standards, the application deployment workflow, and the capability manifest. Candidates live in [`REUSABLE_PATTERNS_CATALOGUE.md`](../REUSABLE_PATTERNS_CATALOGUE.md) until an implementation exists. The `framework` CLI configures standards and, once a package is marked available, installs it with the application's package manager. `framework deploy enable` writes the deploy caller as a separate operation. While the packages are unpublished, adoption records the selection and does not add a dependency.

This repository is not a product, a landing page, or a host. It does not hold one product's business rules or the organisation's deploy credentials. Product secrets stay in the application.

## App-Template

The bootable starter. It owns project setup, the landing page, the starter's configuration values, and the thin deploy caller. It consumes published packages and the shared workflow. The shared deploy connection is a Clain-Apps organisation setting. It does not keep a second copy of the workflow.

## Applications

Product behaviour, the choice of optional capabilities, pinned versions, the committed standards pin, and product secrets. Framework sync replaces files in `.cursor/rules/framework` and leaves the application's other Cursor rules in place.

A new application starts from App-Template. It inherits the same rules, the same `framework.config.json` contract, and the same deploy caller. Do not invent a private deploy pipeline inside one product repository, including AppHub. A pipeline fix belongs in App-Framework. A starter fix belongs in App-Template. AppHub is one application that uses that pipeline. It is not the place those shared rules are designed.

## Adoption

Package, standards, and workflow updates are adopted inside the application repository. The mechanisms are in [`consumer-contract.md`](consumer-contract.md). A candidate has nothing to install.
