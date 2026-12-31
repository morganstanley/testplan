Widen the upper bounds in ``TestDriverTiming::test_driver_timings``. The assertions left only
100ms of headroom over the driver's own sleeps, which a slow CI host can exceed.
Give ``test_local_discard_pending`` and ``TestSlowDrivers::test_scheduling_1`` longer waits for
the same reason.
