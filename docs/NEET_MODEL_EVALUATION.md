# NEET model evaluation
> Historical phase record. The automated predictor described here was retired in Phase 9.1. See [current scope](PREDICTOR_REMOVAL_REPORT.md).

`python3 data-pipeline/backtest.py data-pipeline/data/staged.json` evaluates latest year, median, renormalized weighted recent history and a bounded trend adjustment on reviewed cutoff inputs. Each evaluation uses at least two strictly earlier years from the same seat option and rank type. Output includes sample count, mean absolute rank error and median absolute rank error by target year, rank type and baseline. The trend adjustment is capped at 15% of the weighted baseline.

No official records were available. No model or accuracy is reported and no forecast is activated.
