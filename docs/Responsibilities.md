# Responsibilities

## App-Framework

Reusable packages, shared agent rules, the deploy workflow, and the capability manifest. Candidates stay in the catalogue until they have an implementation.

## App-Template

The Next.js starter. It installs Framework modules. It does not reimplement them.

## Applications

Product behaviour and the on/off choice for each implemented module. The choice lives in `framework.config.json`.

A pipeline fix belongs in App-Framework. A starter fix belongs in App-Template. AppHub is one application that uses the shared pipeline.
