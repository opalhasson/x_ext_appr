// Client Controller (controllerAs: c)
function($scope, spUtil, $sce) {
    var c = this;
    c.starting = false;
    c.error    = null;

    // Trust the HTML description
    $scope.$watch('data.request.description_html', function(v) {
        if (v) c.safeHtml = $sce.trustAsHtml(v);
    });

    // Triggers server script with action='start'
    c.startApproval = function() {
        c.starting         = true;
        c.error            = null;
        c.data.action      = 'start';
        c.data.request_id  = c.data.request.sys_id;
        c.server.update().then(function() {
            c.starting = false;
            if (c.data.serverError) {
                c.error            = c.data.serverError;
                c.data.serverError = null;
            }
        });
    };
}
